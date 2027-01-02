/**
 * Plain-language descriptions of forwarded wallet requests, for the browser
 * page that asks the user's browser wallet to sign for 6529 Desktop.
 *
 * Everything shown is read from the signed request itself, never from a
 * description supplied by the requester. A request the page cannot describe
 * honestly is refused: messages that are not readable text or not one of
 * the exact formats 6529 Desktop signs (an allow-list; sign-in challenges
 * never match), and typed data other than the exact schemas it signs
 * (including the 6529 Network operations on `@/lib/desktop/wallet-network`
 * and the post-quantum enrolment of encrypted chats, `PqEnrolment`).
 */

import { type Address, getTypesForEIP712Domain } from "viem";
import { DESKTOP_GRANT_ORIGIN } from "@/components/e2ee/e2eePlatform";
import {
  APP_GRANT_DOMAIN,
  APP_GRANT_DOMAIN_V2,
  APP_GRANT_PRIMARY_TYPE,
  APP_GRANT_TYPES,
  APP_GRANT_TYPES_V2,
  parseAppGrantMessage,
} from "@/lib/device-signing/app-grant";
import {
  GRANT_DOMAIN,
  GRANT_DOMAIN_V2,
  GRANT_PRIMARY_TYPE,
  GRANT_TYPES,
  GRANT_TYPES_V2,
  renderGrantStatement,
} from "@/lib/e2ee/grant";
import {
  PQ_FIRST_INTENT_PRIMARY_TYPE,
  PQ_FIRST_INTENT_TYPES,
} from "@/lib/e2ee/pq/first-enrolment";
import {
  PQ_DOMAIN,
  PQ_ENROLMENT_PRIMARY_TYPE,
  PQ_ENROLMENT_TYPES,
  PQ_KEY_TYPE,
  PQ_STATEMENT,
  ZERO32,
} from "@/lib/e2ee/pq/records";
import {
  PROFILE_CMS_PUBLISH_DOMAIN_NAME,
  PROFILE_CMS_PUBLISH_DOMAIN_VERSION,
  PROFILE_CMS_PUBLISH_EIP712_TYPES,
  PROFILE_CMS_PUBLISH_PRIMARY_TYPE,
} from "@/lib/profile-cms/builder/publish";
import {
  MEMES_SUBMISSION_DOMAIN,
  MEMES_SUBMISSION_TYPES,
} from "@/services/wallet-signatures/memes-submission-signature";
import {
  readWalletMessageText,
  type WalletRequest,
} from "@/lib/desktop/wallet-forwarding";
import {
  readWalletMessageFormat,
  type WalletMessageFormat,
} from "@/lib/desktop/walletMessageFormats";
import { configuredNetworkId } from "@/lib/desktop/wallet-network/networkId";
import {
  checkNetworkMessage,
  type NetworkSignature,
} from "@/lib/desktop/wallet-network/check";
import {
  NETWORK_DOMAIN_NAME,
  NETWORK_DOMAIN_VERSION,
  networkOperationTypes,
} from "@/lib/desktop/wallet-network/table";
import { checkWalletTransaction } from "@/lib/desktop/wallet-transactions";
import { checkSafeTx } from "@/lib/desktop/wallet-safe-tx/check";
import {
  describeSafeTx,
  type SafeTxDescription,
} from "@/lib/desktop/wallet-safe-tx/describe";
import {
  SAFE_TX_FIELDS,
  SAFE_TX_PINS,
} from "@/lib/desktop/wallet-safe-tx/pins";
import {
  describeWalletTransaction,
  type TransactionDescription,
} from "@/lib/desktop/wallet-transactions/describe";
import {
  readWalletPayloadHash,
  verifyWalletRequestContext,
  type WalletRequestContent,
} from "@/lib/desktop/walletRequestContext";

/** The typed-data schemas the browser page knows how to describe. */
export type WalletTypedDataKind =
  | "encryptedMessagesGrant"
  | "pqEnrolment"
  | "pqFirstRequest"
  | "pqFirstAcknowledge"
  | "pqFirstConfirm"
  | "pqFirstCancel"
  | "signedMessagesGrant"
  | "memesSubmission"
  | "profileSitePublish";

interface WalletRequestDetail {
  /** Field path in the signed message, e.g. `Verification.Wallet`. */
  readonly label: string;
  readonly value: string;
}

export type WalletRequestDescription =
  | {
      readonly kind: "message";
      readonly text: string;
      readonly format: WalletMessageFormat;
      /**
       * The hash the message commits its content to; null for a message
       * with no content behind it (the fee drip).
       */
      readonly payloadHash: string | null;
      /**
       * The content behind that hash, recomputed and matched; null when the
       * app sent none (the content is then known only by its hash).
       */
      readonly content: WalletRequestContent | null;
    }
  | {
      readonly kind: "typedData";
      readonly schema: WalletTypedDataKind;
      /** Plain sentence the signed message itself carries, if any. */
      readonly statement: string | null;
      /** Values for the schema's summary sentence. */
      readonly summary: Readonly<Record<string, string>>;
      /** Every signed field, so nothing is hidden. */
      readonly details: readonly WalletRequestDetail[];
    }
  | {
      /** One change on the 6529 Network (or a profile document) the wallet signs. */
      readonly kind: "network";
      readonly network: NetworkSignature;
      /** Every signed field, so nothing is hidden. */
      readonly details: readonly WalletRequestDetail[];
    }
  | {
      readonly kind: "transaction";
      readonly transaction: TransactionDescription;
    }
  | {
      /** A pinned Safe's governance transaction, for a Safe signer. */
      readonly kind: "safeTx";
      readonly safeTx: SafeTxDescription;
    };

export type WalletRequestRefusal =
  | "unreadable-message"
  | "sign-in-message"
  | "unknown-message"
  | "unknown-typed-data"
  | "unknown-transaction"
  | "transaction-rule"
  | "safe-tx-rule"
  | "network-rule"
  | "settle-signer"
  | "wrong-wallet"
  | "wrong-origin"
  | "statement-mismatch"
  | "context-mismatch";

type DescribedWalletRequest =
  | { readonly ok: true; readonly value: WalletRequestDescription }
  | { readonly ok: false; readonly refusal: WalletRequestRefusal };

/** Typed data that is not exactly a schema this page signs. */
const WRONG_WALLET: WalletRequestRefusal = "wrong-wallet";
const UNKNOWN_TYPED_DATA: WalletRequestRefusal = "unknown-typed-data";

const refuse = (refusal: WalletRequestRefusal): DescribedWalletRequest => ({
  ok: false,
  refusal,
});

const SIWE_HEADER_SUFFIX = " wants you to sign in with your Ethereum account:";

/**
 * 6529 sign-in challenges (the structured "6529 Authentication" message, a
 * SIWE message or any login action) must never be signed through
 * forwarding: they would start a session outside the sign-in flow.
 */
function isSignInMessage(text: string): boolean {
  const lines = text.split(/\r?\n/u).map((line) => line.trim());
  return (
    lines[0] === "6529 Authentication" ||
    lines.some(
      (line) => line.endsWith(SIWE_HEADER_SUFFIX) || line === "Action: login"
    )
  );
}

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Structural equality for the JSON values typed data is made of. */
function sameJson(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => sameJson(item, right[index]))
    );
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = Object.keys(left);
    return (
      keys.length === Object.keys(right).length &&
      keys.every(
        (key) => Object.hasOwn(right, key) && sameJson(left[key], right[key])
      )
    );
  }
  return left === right;
}

type TypedData = Extract<
  WalletRequest,
  { method: "eth_signTypedData_v4" }
>["typedData"];

/**
 * True when the request uses exactly `domain` and `types` (its own
 * `EIP712Domain` entry, when present, must be the one viem derives from
 * that domain, so the wallet hashes the domain that is shown).
 */
function hasSchema(
  typedData: TypedData,
  domain: Json,
  types: Readonly<Record<string, unknown>>
): boolean {
  const { EIP712Domain: domainType, ...rest } = typedData.types;
  const { EIP712Domain: _ignored, ...expectedTypes } = types;
  return (
    sameJson(typedData.domain, domain) &&
    sameJson(rest, expectedTypes) &&
    (domainType === undefined ||
      sameJson(domainType, getTypesForEIP712Domain({ domain })))
  );
}

/**
 * Every signed value as text, nested fields as dotted paths; a list of
 * structs as one path per element (`body.budgets.0.limit`).
 */
function flatten(value: Json, prefix = ""): WalletRequestDetail[] {
  return Object.entries(value).flatMap(([key, item]) => {
    const label = prefix ? `${prefix}.${key}` : key;
    if (isRecord(item)) return flatten(item, label);
    if (Array.isArray(item) && item.some(isRecord)) {
      return item.flatMap((entry, index) =>
        isRecord(entry)
          ? flatten(entry, `${label}.${index}`)
          : [{ label: `${label}.${index}`, value: String(entry) }]
      );
    }
    const text = Array.isArray(item)
      ? item.map(String).join(", ")
      : String(item);
    return [{ label, value: text }];
  });
}

const sameAddress = (value: unknown, address: Address): boolean =>
  typeof value === "string" && value.toLowerCase() === address.toLowerCase();

const asText = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

function typed(
  schema: WalletTypedDataKind,
  message: Json,
  statement: string | null,
  summary: Record<string, string>
): DescribedWalletRequest {
  return {
    ok: true,
    value: {
      kind: "typedData",
      schema,
      statement,
      summary,
      details: flatten(message),
    },
  };
}

function describeEncryptedMessagesGrant(
  typedData: TypedData,
  address: Address
): DescribedWalletRequest {
  const { message } = typedData;
  if (!sameAddress(message["wallet"], address)) return refuse(WRONG_WALLET);
  if (message["origin"] !== DESKTOP_GRANT_ORIGIN) return refuse("wrong-origin");
  const statement = message["statement"];
  const deviceKey = message["deviceKey"];
  const expiresAt = Number(message["expiresAt"]);
  if (
    typeof statement !== "string" ||
    typeof deviceKey !== "string" ||
    !Number.isSafeInteger(expiresAt) ||
    renderGrantStatement(deviceKey, expiresAt) !== statement
  ) {
    return refuse("statement-mismatch");
  }
  return typed("encryptedMessagesGrant", message, statement, {});
}

function describeSignedMessagesGrant(
  typedData: TypedData,
  address: Address
): DescribedWalletRequest {
  const { message } = typedData;
  if (!sameAddress(message["wallet"], address)) return refuse(WRONG_WALLET);
  if (message["origin"] !== DESKTOP_GRANT_ORIGIN) return refuse("wrong-origin");
  // The wallet's JSON carries the uint64 times as decimal strings; the
  // grant reader takes numbers and checks the statement against the fields.
  const read = parseAppGrantMessage(
    JSON.stringify({
      ...message,
      issuedAt: Number(message["issuedAt"]),
      expiresAt: Number(message["expiresAt"]),
    })
  );
  const statement = message["statement"];
  if (!read || typeof statement !== "string") {
    return refuse("statement-mismatch");
  }
  return typed("signedMessagesGrant", message, statement, {});
}

const BYTES32 = /^0x[0-9a-f]{64}$/u;

const isNonzeroBytes32 = (value: unknown): value is string =>
  typeof value === "string" && BYTES32.test(value) && value !== ZERO32;

// Match the API's enrolment window before asking for a signature.
// The API checks the time again on submission.
function freshEnrolment(value: unknown, nowMs: number): boolean {
  const issuedAt =
    typeof value === "string" && /^[1-9][0-9]*$/u.test(value)
      ? Number(value)
      : value;
  const now = Math.floor(nowMs / 1000);
  return (
    typeof issuedAt === "number" &&
    Number.isSafeInteger(issuedAt) &&
    issuedAt > 0 &&
    Number.isSafeInteger(now) &&
    now > 0 &&
    issuedAt >= now - 86_400 &&
    issuedAt <= now + 600
  );
}

/**
 * The post-quantum enrolment of encrypted chats (D258(b) F9): the exact
 * statement, the connected wallet, key type 8, two different nonzero key
 * hashes, no previous root, a device set and a nonzero nonce. The summary
 * names the wallet, the profile and both key hashes.
 */
function describePqEnrolment(
  typedData: TypedData,
  address: Address,
  nowMs: number
): DescribedWalletRequest {
  const { message } = typedData;
  if (!sameAddress(message["wallet"], address)) return refuse(WRONG_WALLET);
  if (message["statement"] !== PQ_STATEMENT) {
    return refuse("statement-mismatch");
  }
  const profile = message["profile"];
  const root = message["rootKeyHash"];
  const control = message["controlKeyHash"];
  const keyType = message["keyType"];
  if (
    typeof profile !== "string" ||
    profile === "" ||
    !freshEnrolment(message["issuedAt"], nowMs) ||
    // uint8 8: the number or exactly its decimal text (not "08" or [8]).
    (keyType !== PQ_KEY_TYPE && keyType !== String(PQ_KEY_TYPE)) ||
    !isNonzeroBytes32(root) ||
    !isNonzeroBytes32(control) ||
    root === control ||
    message["previousRootKeyHash"] !== ZERO32 ||
    typeof message["deviceSet"] !== "string" ||
    !BYTES32.test(message["deviceSet"]) ||
    !isNonzeroBytes32(message["nonce"])
  ) {
    return refuse(UNKNOWN_TYPED_DATA);
  }
  return typed("pqEnrolment", message, PQ_STATEMENT, {
    wallet: address.toLowerCase(),
    profile,
    rootKeyHash: root,
    controlKeyHash: control,
  });
}

const firstActionSchema = (action: unknown): WalletTypedDataKind | null => {
  switch (action) {
    case "request":
      return "pqFirstRequest";
    case "acknowledge":
      return "pqFirstAcknowledge";
    case "confirm":
      return "pqFirstConfirm";
    case "cancel":
      return "pqFirstCancel";
    default:
      return null;
  }
};

/** The browser signs for its own wallet only. Device receipts never go
 * through wallet forwarding, and only the primary can start a request. */
function describeFirstIntent(
  message: Json,
  address: Address
): DescribedWalletRequest {
  const actor = message["actor"];
  const primary = message["primaryWallet"];
  const profile = message["profile"];
  const action = message["action"];
  const backup = message["backupId"];
  const schema = firstActionSchema(action);
  if (actor !== address.toLowerCase()) return refuse(WRONG_WALLET);
  if (
    !schema ||
    Object.keys(message).length !==
      PQ_FIRST_INTENT_TYPES.PqFirstEnrolmentIntent.length ||
    typeof profile !== "string" ||
    !/^[A-Za-z0-9_-]+$/u.test(profile) ||
    typeof primary !== "string" ||
    !/^0x[0-9a-f]{40}$/u.test(primary) ||
    typeof backup !== "string" ||
    !/^0x[0-9a-f]{32}$/u.test(backup) ||
    [actor, primary, backup].some((value) => /^0x0+$/u.test(value))
  )
    return refuse(UNKNOWN_TYPED_DATA);
  if (action !== "cancel" && (action === "request") !== (primary === actor)) {
    return refuse(WRONG_WALLET);
  }
  if (
    !["requestId", "deviceKey", "rootKeyHash", "challenge"].every((field) =>
      isNonzeroBytes32(message[field])
    )
  ) {
    return refuse(UNKNOWN_TYPED_DATA);
  }
  return typed(schema, message, null, { profile });
}

function describeMemesSubmission(
  typedData: TypedData,
  address: Address,
  pageOrigin: string
): DescribedWalletRequest {
  const { message } = typedData;
  const verification = message["Verification"];
  if (
    !isRecord(verification) ||
    !sameAddress(verification["Wallet"], address)
  ) {
    return refuse(WRONG_WALLET);
  }
  if (verification["Origin"] !== pageOrigin) return refuse("wrong-origin");
  return typed("memesSubmission", message, asText(message["Notice"]) || null, {
    artwork: asText(message["Artwork"]),
    destination: asText(message["Destination"]),
  });
}

function describeProfileSitePublish(
  typedData: TypedData
): DescribedWalletRequest {
  const { message } = typedData;
  return typed("profileSitePublish", message, null, {
    handle: asText(message["handle"]),
    version: asText(message["version"]),
  });
}

/**
 * A 6529 Network signature: the exact domain of this build's network, the
 * exact types of an operation on the list, and its message rules
 * (`@/lib/desktop/wallet-network/check`). Anything else in that domain is
 * refused.
 */
function describeNetwork(
  typedData: TypedData,
  address: Address,
  nowMs: number
): DescribedWalletRequest {
  const networkId = configuredNetworkId();
  const types = networkOperationTypes(typedData.primaryType);
  if (
    networkId === null ||
    types === null ||
    !hasSchema(
      typedData,
      {
        name: NETWORK_DOMAIN_NAME,
        version: NETWORK_DOMAIN_VERSION,
        salt: networkId,
      },
      types
    )
  ) {
    return refuse(UNKNOWN_TYPED_DATA);
  }
  const bodyFields =
    types[`${typedData.primaryType}Body`]?.map((field) => field.name) ?? null;
  const checked = checkNetworkMessage(
    typedData.primaryType,
    typedData.message,
    bodyFields,
    address,
    nowMs
  );
  if (!checked.ok) return refuse(checked.problem);
  return {
    ok: true,
    value: {
      kind: "network",
      network: checked.value,
      details: flatten(typedData.message),
    },
  };
}

function describeNetworkOrPq(
  typedData: TypedData,
  address: Address,
  nowMs: number
): DescribedWalletRequest {
  const { primaryType } = typedData;
  // Under the 6529 Network's name but the pre-genesis salt: checked before
  // the network table, which refuses everything else in that name.
  if (
    primaryType === PQ_ENROLMENT_PRIMARY_TYPE &&
    hasSchema(typedData, PQ_DOMAIN, PQ_ENROLMENT_TYPES)
  ) {
    return describePqEnrolment(typedData, address, nowMs);
  }
  if (primaryType === PQ_FIRST_INTENT_PRIMARY_TYPE) {
    return hasSchema(typedData, PQ_DOMAIN, PQ_FIRST_INTENT_TYPES)
      ? describeFirstIntent(typedData.message, address)
      : refuse(UNKNOWN_TYPED_DATA);
  }
  return describeNetwork(typedData, address, nowMs);
}

function describeTypedData(
  typedData: TypedData,
  request: WalletRequest,
  pageOrigin: string,
  nowMs: number
): DescribedWalletRequest {
  const { primaryType, domain } = typedData;
  const { address } = request;
  if (domain["name"] === NETWORK_DOMAIN_NAME) {
    return describeNetworkOrPq(typedData, address, nowMs);
  }
  if (
    primaryType === GRANT_PRIMARY_TYPE &&
    (hasSchema(typedData, GRANT_DOMAIN, GRANT_TYPES) ||
      hasSchema(typedData, GRANT_DOMAIN_V2, GRANT_TYPES_V2))
  ) {
    return describeEncryptedMessagesGrant(typedData, address);
  }
  if (
    primaryType === APP_GRANT_PRIMARY_TYPE &&
    (hasSchema(typedData, APP_GRANT_DOMAIN, APP_GRANT_TYPES) ||
      hasSchema(typedData, APP_GRANT_DOMAIN_V2, APP_GRANT_TYPES_V2))
  ) {
    return describeSignedMessagesGrant(typedData, address);
  }
  if (
    primaryType === "MemeCardSubmission" &&
    hasSchema(typedData, MEMES_SUBMISSION_DOMAIN, MEMES_SUBMISSION_TYPES)
  ) {
    return describeMemesSubmission(typedData, address, pageOrigin);
  }
  if (primaryType === PROFILE_CMS_PUBLISH_PRIMARY_TYPE) {
    // The domain names the request's chain; a Safe adds its contract, which
    // a browser-wallet profile never has.
    const profileDomain = {
      name: PROFILE_CMS_PUBLISH_DOMAIN_NAME,
      version: PROFILE_CMS_PUBLISH_DOMAIN_VERSION,
      chainId: request.chainId,
    };
    if (
      hasSchema(typedData, profileDomain, PROFILE_CMS_PUBLISH_EIP712_TYPES) &&
      domain["verifyingContract"] === undefined
    ) {
      return describeProfileSitePublish(typedData);
    }
  }
  if (primaryType === "SafeTx") {
    const safeTx = describePinnedSafeTx(typedData);
    if (safeTx !== null) return safeTx;
  }
  return refuse(UNKNOWN_TYPED_DATA);
}

/**
 * A Safe transaction for a pinned Safe (exact SafeTx schema and domain),
 * checked against the SafeTx rules (`@/lib/desktop/wallet-safe-tx`); null
 * when the typed data is not a pinned Safe's SafeTx at all.
 */
function describePinnedSafeTx(
  typedData: TypedData
): DescribedWalletRequest | null {
  const pinned = SAFE_TX_PINS.some((pin) =>
    hasSchema(
      typedData,
      { chainId: pin.chainId, verifyingContract: pin.safe },
      { SafeTx: SAFE_TX_FIELDS }
    )
  );
  if (!pinned) return null;
  const checked = checkSafeTx(typedData.domain, typedData.message);
  if (!checked.ok) return refuse("safe-tx-rule");
  return {
    ok: true,
    value: { kind: "safeTx", safeTx: describeSafeTx(checked) },
  };
}

/**
 * An allow-listed transaction (see `@/lib/desktop/wallet-transactions`),
 * decoded strictly from the request itself; anything else is refused.
 */
function describeTransaction(
  request: Extract<WalletRequest, { method: "eth_sendTransaction" }>
): DescribedWalletRequest {
  const { from, to, data, value } = request.transaction;
  const amount = BigInt(value);
  const checked = checkWalletTransaction(
    { from, to, data, value: amount },
    request.chainId
  );
  if (!checked.ok) return refuse(checked.problem);
  return {
    ok: true,
    value: {
      kind: "transaction",
      transaction: describeWalletTransaction(checked, from, amount),
    },
  };
}

/** The refusal for a request whose description threw. */
const REFUSAL_ON_ERROR: Readonly<
  Record<WalletRequest["method"], WalletRequestRefusal>
> = {
  personal_sign: "unknown-message",
  eth_signTypedData_v4: UNKNOWN_TYPED_DATA,
  eth_sendTransaction: "unknown-transaction",
};

/** A `personal_sign` message on the allow-list, with any content it commits to. */
function describeMessage(
  request: Extract<WalletRequest, { method: "personal_sign" }>,
  pageOrigin: string
): DescribedWalletRequest {
  const text = readWalletMessageText(request.message);
  if (text === null) return refuse("unreadable-message");
  if (isSignInMessage(text)) return refuse("sign-in-message");
  const format = readWalletMessageFormat(text, request.address, pageOrigin);
  if (format === null) return refuse("unknown-message");
  if (format === "networkDrip") {
    // Nothing stands behind the drip message: it carries no content.
    if (request.context !== undefined) return refuse("context-mismatch");
    return {
      ok: true,
      value: {
        kind: "message",
        text,
        format,
        payloadHash: null,
        content: null,
      },
    };
  }
  const payloadHash = readWalletPayloadHash(text, format);
  if (payloadHash === null) return refuse("unknown-message");
  if (request.context === undefined) {
    return {
      ok: true,
      value: { kind: "message", text, format, payloadHash, content: null },
    };
  }
  // Content that does not hash to what the message commits to is never
  // shown, and the request is not offered for signing.
  const content = verifyWalletRequestContext(text, format, request.context);
  if (content === null) return refuse("context-mismatch");
  return {
    ok: true,
    value: { kind: "message", text, format, payloadHash, content },
  };
}

/** The description itself; may throw on odd input (see below). */
function describeUnchecked(
  request: WalletRequest,
  pageOrigin: string,
  nowMs: number
): DescribedWalletRequest {
  if (request.method === "personal_sign") {
    return describeMessage(request, pageOrigin);
  }
  if (request.method === "eth_sendTransaction") {
    return describeTransaction(request);
  }
  return describeTypedData(request.typedData, request, pageOrigin, nowMs);
}

/**
 * Describe a validated request for the browser page, or say why it must be
 * refused. `pageOrigin` is the browser page's own origin, which is also the
 * app's origin. `nowMs`: the clock for network headers and chat enrolments.
 * Never throws: anything unexpected in the untrusted request
 * (dates, nesting, values) is a refusal.
 */
export function describeWalletRequest(
  request: WalletRequest,
  pageOrigin: string,
  nowMs: number = Date.now()
): DescribedWalletRequest {
  try {
    return describeUnchecked(request, pageOrigin, nowMs);
  } catch {
    return refuse(REFUSAL_ON_ERROR[request.method]);
  }
}
