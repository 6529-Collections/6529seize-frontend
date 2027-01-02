import { getAddress, type Hex } from "viem";

import { displayHandle, isKnownHandle } from "@/helpers/chainHandle";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import { addressWord } from "@/lib/chain-identity/state";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/transactions";

import type { DraftAsk } from "./draftAsk";
import type { Cover, HeldFacts, WalletRulesFacts } from "./reads";
import type { TxState } from "./status";

/**
 * Send's checks, as the 6529 validator app's Send makes them (send.js
 * sendModel, held.js holdOf): what the holder typed, checked as they type,
 * and what the page knows from the chain's reads. Pure: the screen reads
 * the chain and passes what it read; nothing here reads or signs.
 */

/** One line under a field: its tone, its words and their values. */
export interface Say {
  readonly tone: "ok" | "bad" | "dim" | "warn";
  readonly key: MessageKey;
  readonly values?: Readonly<Record<string, string | number>>;
}

const say = (
  tone: Say["tone"],
  key: MessageKey,
  values?: Readonly<Record<string, string | number>>
): Say => (values === undefined ? { tone, key } : { tone, key, values });

const ZERO_ADDRESS = /^0x0{40}$/i;
const UNIT = 10n ** 18n;

const lower = (value: string): string => value.toLowerCase();

/** An amount as a sentence shows it: whole units as they are, else exact. */
export function plainAmount(units: bigint): string {
  const whole = units / UNIT;
  const fraction = (units % UNIT)
    .toString()
    .padStart(18, "0")
    .replace(/0+$/, "");
  const grouped = whole.toLocaleString("en-US");
  return fraction ? `${grouped}.${fraction}` : grouped;
}

/** "1,234,567": groups of three after the first, which has one to three. */
export function groupsOk(text: string): boolean {
  const [head = "", ...tail] = text.split(",");
  return (
    /^\d{1,3}$/.test(head) &&
    tail.length > 0 &&
    tail.every((group) => /^\d{3}$/.test(group))
  );
}

/** What parseAmount gives: base units, or the problem in words. */
type ParsedAmount =
  | { readonly units: bigint }
  | { readonly problem: MessageKey };

/** An amount typed in whole units, as the validator app's parseAmount reads it. */
export function parseAmount(text: string): ParsedAmount {
  const raw = text.trim();
  if (raw === "") {
    return { problem: "transactions.send.amount.enter" };
  }
  const [whole = "", ...rest] = raw.split(".");
  const notDigits: ParsedAmount = {
    problem: "transactions.send.amount.digits",
  };
  if (rest.some((part) => part.includes(","))) {
    return notDigits;
  }
  if (whole.includes(",") && !groupsOk(whole)) {
    return notDigits;
  }
  const digitsOnly = whole.replace(/,/g, "");
  const fraction = rest[0] ?? "";
  if (
    rest.length > 1 ||
    !/^\d*$/.test(digitsOnly) ||
    !/^\d*$/.test(fraction) ||
    (digitsOnly === "" && fraction === "")
  ) {
    return notDigits;
  }
  if (fraction.length > 18) {
    return { problem: "transactions.send.amount.places" };
  }
  const units =
    BigInt(digitsOnly === "" ? "0" : digitsOnly) * UNIT +
    BigInt((fraction + "0".repeat(18)).slice(0, 18));
  return units === 0n
    ? { problem: "transactions.send.amount.zero" }
    : { units };
}

/** A recipient may omit @, but the T- prefix names a distinct identity. */
export function handleOf(text: string): string | null {
  const value = lower(text.trim().replace(/^@/, ""));
  return isKnownHandle(value) ? value : null;
}

/** Whether a mixed-case address has its EIP-55 checksum right. */
export function checksumOk(address: string): boolean {
  if (
    address === lower(address) ||
    address.slice(2) === address.slice(2).toUpperCase()
  ) {
    return true;
  }
  try {
    return getAddress(address) === address;
  } catch {
    return false;
  }
}

/** The address in groups of four after its 0x, to read against its source. */
export const fullAddress = (address: string): string =>
  `0x ${lower(address)
    .slice(2)
    .replace(/(.{4})(?=.)/g, "$1 ")}`;

/** An address shortened as 6529.io's chain pages show one. */
const short = (address: string): string =>
  `${address.slice(0, 8)}…${address.slice(-6)}`;

/** What the page read for the recipient as typed. */
interface RecipientReads {
  /** The handle's identity: undefined while asked, null for none. */
  readonly handle?: ChainIdentity | "unknown" | null | undefined;
  /** What a 64-digit account is, by its identity read. */
  readonly accountKind?: "identity" | "shared" | null | undefined;
}

/** The recipient as checked: where it goes and the line under the field. */
export interface Recipient {
  readonly to: string;
  readonly ok: boolean;
  readonly note: Say | null;
  /** The lowercase form the chain keeps, for an address typed with capitals. */
  readonly lowerForm: string | null;
  /** The handle it was typed as, with its identity. */
  readonly via: {
    readonly handle: string;
    readonly identity: ChainIdentity;
  } | null;
}

/** "Goes to 0x…, @h's primary wallet", with why where it has several. */
function handleWords(handle: string, identity: ChainIdentity): Say {
  const n = identity.wallets.length;
  const to = lower(identity.primary);
  if (n < 2) {
    return say("ok", "transactions.send.to.handleOne", { address: to, handle });
  }
  const source = (identity as { readonly primarySource?: unknown })
    .primarySource;
  return say(
    "ok",
    source === "delegation"
      ? "transactions.send.to.handleDelegation"
      : "transactions.send.to.handleAnchor",
    { address: to, handle, count: n }
  );
}

const noRecipient = (text: string): Recipient => ({
  to: text,
  ok: false,
  note: null,
  lowerForm: null,
  via: null,
});

const badRecipient = (
  text: string,
  key: MessageKey,
  values?: Record<string, string | number>
): Recipient => ({ ...noRecipient(text), note: say("bad", key, values) });

/** A recipient typed as a handle: its identity's primary wallet. */
function checkHandle(
  text: string,
  from: string | null,
  reads: RecipientReads
): Recipient {
  const handle = handleOf(text);
  if (handle === null) {
    return badRecipient(text, "chainIdentity.onboarding.invalidNext");
  }
  if (reads.handle === undefined) {
    return {
      ...noRecipient(text),
      note: say("dim", "transactions.send.to.checking"),
    };
  }
  if (reads.handle === null) {
    return badRecipient(text, "transactions.send.to.noHandle", {
      handle: displayHandle(handle),
    });
  }
  if (
    reads.handle === "unknown" ||
    reads.handle.handle?.toLowerCase() !== handle ||
    !/^0x[0-9a-fA-F]{40}$/.test(reads.handle.primary)
  ) {
    return {
      ...noRecipient(text),
      note: say("dim", "transactions.send.to.handleUnanswered"),
    };
  }
  const to = lower(reads.handle.primary);
  if (from !== null && to === lower(from)) {
    return { ...badRecipient(text, "transactions.send.to.self"), to };
  }
  return {
    to,
    ok: true,
    note: handleWords(displayHandle(handle), reads.handle),
    lowerForm: null,
    via: { handle, identity: reads.handle },
  };
}

const ACCOUNT_KINDS: Readonly<Record<"identity" | "shared", MessageKey>> = {
  identity: "transactions.send.to.intoIdentity",
  shared: "transactions.send.to.intoShared",
};

/** Send's checks 2 and 3: the recipient as typed. */
export function checkRecipient(
  typed: string,
  from: string | null,
  reads: RecipientReads
): Recipient {
  const text = typed.trim();
  if (text === "") {
    return noRecipient(text);
  }
  if (!/^0x/i.test(text)) {
    return checkHandle(text, from, reads);
  }
  const bad = (key: MessageKey): Recipient => badRecipient(text, key);
  if (/^0x[0-9a-fA-F]{64}$/.test(text)) {
    const kind = reads.accountKind ?? null;
    return bad(
      kind === null ? "transactions.send.to.intoAccount" : ACCOUNT_KINDS[kind]
    );
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(text)) {
    return bad("transactions.send.to.hint");
  }
  if (!checksumOk(text)) {
    return bad("transactions.send.to.checksum");
  }
  if (ZERO_ADDRESS.test(text)) {
    return bad("transactions.send.to.zero");
  }
  if (from !== null && lower(text) === lower(from)) {
    return bad("transactions.send.to.self");
  }
  return {
    to: lower(text),
    ok: true,
    note: null,
    lowerForm: text === lower(text) ? null : lower(text),
    via: null,
  };
}

/**
 * Send's check 4: what the address is, from its held read. One that never
 * signed on the chain gets the contract-wallet sentence. The gateway has
 * no "sent before" read yet, so every address outside the identity's own
 * wallets is asked about in full before the wallet opens.
 */
export function addressFacts(
  to: string,
  ownWallets: readonly string[],
  held: HeldFacts | "unknown" | null | undefined
): { readonly note: Say | null; readonly confirm: boolean } {
  const own = ownWallets.some((w) => lower(w) === lower(to));
  if (own) {
    return {
      note: say("ok", "transactions.send.to.ownWallet"),
      confirm: false,
    };
  }
  const neverSigned =
    typeof held === "object" && held !== null && !held.usedChain;
  return {
    note: neverSigned ? say("dim", "transactions.send.to.neverSigned") : null,
    confirm: true,
  };
}

/** What happens to the transfer at its recipient (held.js holdOf). */
export interface Hold {
  readonly state:
    | "off"
    | "asking"
    | "unknown"
    | "at_once"
    | "small"
    | "full"
    | "waits";
  /** Sign stays off: still asking, or at a limit. */
  readonly block: boolean;
  readonly note: Say | null;
  /** When a held transfer comes back, ms. */
  readonly until: number | null;
}

/**
 * Send's check 5: held transfers. `to` and `from` are the two held reads
 * (undefined while asked, null where the gateway has none), `claimRuns`
 * whether GET /v1/ops lists PENDING_CLAIM, `now` the time the page counts
 * from, `date` how the page writes a date. Where the chain holds
 * transfers and the gateway has no held read, Sign waits, as held.js holdOf
 * does: the page can't tell whether this one would wait or pass a limit.
 */
export function holdOf(input: {
  readonly amount: bigint;
  readonly claimRuns: boolean;
  readonly toHeld: HeldFacts | "unknown" | null | undefined;
  readonly fromHeld: HeldFacts | "unknown" | null | undefined;
  readonly to: string;
  readonly now: number;
  readonly date: (ms: number) => string;
}): Hold {
  const { amount, toHeld: R, fromHeld: F } = input;
  const what = plainAmount(amount);
  const off: Hold = { state: "off", block: false, note: null, until: null };
  if (R === null) {
    return input.claimRuns
      ? {
          state: "unknown",
          block: true,
          note: say("dim", "transactions.send.hold.unknownTo", {
            amount: what,
          }),
          until: null,
        }
      : off;
  }
  if (R === undefined || F === undefined) {
    return {
      state: "asking",
      block: true,
      note: say("dim", "transactions.send.hold.asking"),
      until: null,
    };
  }
  if (R === "unknown") {
    return {
      state: "unknown",
      block: true,
      note: say("dim", "transactions.send.hold.unknownTo", { amount: what }),
      until: null,
    };
  }
  if (!R.holdsNow) {
    return off;
  }
  if (R.usedChain) {
    return {
      state: "at_once",
      block: false,
      note: say("ok", "transactions.send.hold.atOnce", { amount: what }),
      until: null,
    };
  }
  if (R.minPending !== null && amount < R.minPending) {
    return {
      state: "small",
      block: false,
      note: say("ok", "transactions.send.hold.small", {
        least: plainAmount(R.minPending),
      }),
      until: null,
    };
  }
  if (R.counts.asRecipient >= R.counts.recipientLimit) {
    return {
      state: "full",
      block: true,
      note: say("bad", "transactions.send.hold.fullTo", {
        address: short(lower(input.to)),
        limit: R.counts.recipientLimit,
      }),
      until: null,
    };
  }
  if (F === null || F === "unknown") {
    return {
      state: "unknown",
      block: true,
      note: say("dim", "transactions.send.hold.unknownFrom", { amount: what }),
      until: null,
    };
  }
  if (F.counts.asSender >= F.counts.limit) {
    return {
      state: "full",
      block: true,
      note: say("bad", "transactions.send.hold.fullFrom", {
        limit: F.counts.limit,
      }),
      until: null,
    };
  }
  if (R.expiryMs === null) {
    return {
      state: "unknown",
      block: true,
      note: say("dim", "transactions.send.hold.unknownTo", { amount: what }),
      until: null,
    };
  }
  const until = input.now + R.expiryMs;
  return {
    state: "waits",
    block: false,
    note: say("warn", "transactions.send.hold.waits", {
      amount: what,
      date: input.date(until),
    }),
    until,
  };
}

/** The fee the page shows before Sign, from a draft of the same transfer. */
export interface FeeQuote {
  /** The fee at the head's fees: "about". */
  readonly about: bigint;
  /** The most it can be: the draft's maxFee. */
  readonly most: bigint;
  readonly maxWork: bigint;
  /** The sponsorship that pays it; null for the wallet's own fee. */
  readonly cover: Cover | null;
}

/** Send's check 6: the amount against what the wallet holds. */
export function checkAmount(input: {
  readonly typed: string;
  readonly balance: bigint | null;
  readonly quote: FeeQuote | null;
}): {
  readonly units: bigint | null;
  readonly note: Say | null;
  readonly wait: boolean;
} {
  if (input.typed.trim() === "") {
    return { units: null, note: null, wait: false };
  }
  const parsed = parseAmount(input.typed);
  if ("problem" in parsed) {
    return { units: null, note: say("bad", parsed.problem), wait: false };
  }
  if (input.balance === null || input.quote === null) {
    return { units: parsed.units, note: null, wait: true };
  }
  const { cover, most } = input.quote;
  const feeShare = cover?.paysFailures === true ? 0n : most;
  if (parsed.units + feeShare > input.balance) {
    const holds = plainAmount(input.balance);
    if (cover !== null && feeShare === 0n) {
      return {
        units: null,
        note: say("bad", "transactions.send.amount.overSponsored", { holds }),
        wait: false,
      };
    }
    return {
      units: null,
      note: say(
        "bad",
        cover === null
          ? "transactions.send.amount.over"
          : "transactions.send.amount.overIfFails",
        { holds, needs: plainAmount(parsed.units + most) }
      ),
      wait: false,
    };
  }
  return { units: parsed.units, note: null, wait: false };
}

const BALANCE_NOTES: readonly MessageKey[] = [
  "transactions.send.amount.over",
  "transactions.send.amount.overIfFails",
  "transactions.send.amount.overSponsored",
];

/**
 * Whether the amount's note already says what the wallet holds (an amount
 * over the balance), so the "In this wallet" line would say it twice.
 */
export const noteSaysBalance = (note: Say | null): boolean =>
  note !== null && BALANCE_NOTES.includes(note.key);

/**
 * The line under a grey Sign where no other line says why (the validator
 * app's signWhy): what is still to fill in, or the network not yet read.
 * Null once To and Amount are filled in and the network is known; then the
 * line beside whatever holds Sign says why.
 */
export function signWhy(input: {
  readonly to: string;
  readonly amount: string;
  readonly networkKnown: boolean;
}): Say | null {
  const noTo = input.to.trim() === "";
  const noAmount = input.amount.trim() === "";
  if (noTo && noAmount) {
    return say("dim", "transactions.send.why.both");
  }
  if (noTo) {
    return say("dim", "transactions.send.why.to");
  }
  if (noAmount) {
    return say("dim", "transactions.send.why.amount");
  }
  return input.networkKnown
    ? null
    : say("dim", "transactions.send.why.network");
}

/**
 * The identity's wallets Send offers to send from, those holding more than
 * 0 $fake6529, and how many of its wallets that leaves out.
 */
export function sendingWallets(
  wallets: readonly Hex[],
  balances: ReadonlyMap<Hex, bigint>
): { readonly holding: Hex[]; readonly left: number } {
  const holding = wallets.filter((w) => (balances.get(w) ?? 0n) > 0n);
  return { holding, left: wallets.length - holding.length };
}

/** The most this wallet can send now: its balance less the fee at its most. */
export function mostToSend(
  balance: bigint | null,
  quote: FeeQuote | null
): bigint | null {
  if (balance === null || quote === null) {
    return null;
  }
  const feeShare = quote.cover?.paysFailures === true ? 0n : quote.most;
  return balance > feeShare ? balance - feeShare : 0n;
}

/**
 * Send's check 8: the wallet's own rules and the identity's kind, one line
 * each, and whether Sign can be offered at all, on the chain's own path
 * (chain-tx wallet_rules.rs judge): a key that alone meets MONEY pays any
 * amount, with no daily limit and no lock check; else a key that alone
 * meets EVERYDAY pays, while the wallet isn't locked, up to what is left
 * of the daily limit; else another signer must sign too. What needs
 * another signer, a recovery code or a proposal is done elsewhere.
 */
export function walletRulesLine(input: {
  readonly rules: WalletRulesFacts | "unknown" | null | undefined;
  readonly identityKind: string | null;
  readonly amount: bigint | null;
}): Say | null {
  if (input.identityKind === "shared") {
    return say("bad", "transactions.send.rules.shared");
  }
  const rules = input.rules;
  if (rules === undefined || rules === null) {
    return null;
  }
  if (rules === "unknown") {
    return say("bad", "transactions.send.rules.unread");
  }
  if (rules.moneyAlone) {
    return null;
  }
  if (!rules.everydayAlone) {
    return say("bad", "transactions.send.rules.cosign");
  }
  if (rules.locked) {
    return say("bad", "transactions.send.rules.locked");
  }
  if (rules.dailyLeft === null) {
    return say("bad", "transactions.send.rules.unread");
  }
  if (input.amount !== null && input.amount > rules.dailyLeft) {
    return say("bad", "transactions.send.rules.daily", {
      left: plainAmount(rules.dailyLeft),
    });
  }
  return null;
}

/**
 * BALANCE_TRANSFER to an address (recipient kind 2) from the wallet itself:
 * principal zero, keyType 1, nonce lane 0, no memo, as the validator app's
 * Send asks it (send.js transferAsk). Fee mode 1 with the allowance when a
 * sponsorship pays. A separate case from the identity funding transfer
 * (lib/desktop/wallet-network/checkTransfer.ts), which stays as it is.
 */
export function transferAsk(input: {
  readonly from: string;
  readonly to: string;
  readonly amount: bigint;
  readonly currencyAsset: Hex;
  readonly cover: Cover | null;
}): DraftAsk {
  return {
    opType: "BALANCE_TRANSFER",
    opVersion: 1,
    principal: null,
    keyType: 1,
    signer: lower(input.from) as Hex,
    nonceLane: 0,
    body: {
      assetId: input.currencyAsset,
      amount: input.amount.toString(),
      recipientKind: 2,
      recipient: addressWord(input.to as Hex),
      memo: null,
    },
    ...(input.cover === null
      ? {}
      : { feeMode: 1 as const, sponsorRef: input.cover.allowanceId }),
  };
}

/**
 * What the wallet's signature request shows, to compare before signing, as
 * the 6529 validator app's Send card says it (send.js checkCard): the
 * amount as the wallet writes it, in base units with all 18 decimal
 * places, and its plain reading; the recipient's last 8 characters (the
 * wallet writes the address with 24 zeros in front); when a sponsorship
 * pays, fee mode 1 and the end of its ID; and, once the draft is back, the
 * fee limit as the wallet writes it, with its plain reading. Before the
 * draft there is no limit to compare: the validator app's card shows none
 * either.
 */
export interface WalletCheck {
  readonly amountRaw: string;
  readonly amount: string;
  readonly recipientEnd: string;
  readonly sponsor: {
    readonly address: string;
    readonly refEnd: string;
  } | null;
  /** The signed maxFee; null until the draft is back. */
  readonly maxFeeRaw: string | null;
  readonly maxFee: string | null;
}

/** The card for a transfer not drafted yet: no fee limit to compare. */
export function walletCheck(input: {
  readonly amount: bigint;
  readonly to: string;
  readonly cover: Cover | null;
}): WalletCheck {
  return {
    amountRaw: input.amount.toString(),
    amount: plainAmount(input.amount),
    recipientEnd: lower(input.to).slice(-8),
    sponsor:
      input.cover === null
        ? null
        : {
            address: lower(input.cover.sponsor),
            refEnd: lower(input.cover.allowanceId).slice(-4),
          },
    maxFeeRaw: null,
    maxFee: null,
  };
}

const record = (value: unknown): Readonly<Record<string, unknown>> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : null;
const units = (value: unknown): bigint | null =>
  typeof value === "string" && /^\d{1,39}$/.test(value) ? BigInt(value) : null;
const word = (value: unknown): string | null =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value)
    ? lower(value)
    : null;

/**
 * The card read from the typed data's message the wallet is given, so
 * each line is the field the wallet shows: body.amount, body.recipient,
 * header.feeMode and header.sponsorRef, header.maxFee. `cover` names the
 * sponsorship the page chose; the card names it only while the message
 * is in fee mode 1 with that sponsorship's ID. Null for a message that
 * isn't a transfer's.
 */
export function signedCheck(
  message: Readonly<Record<string, unknown>>,
  cover: Cover | null
): WalletCheck | null {
  const header = record(message["header"]);
  const body = record(message["body"]);
  const amount = units(body?.["amount"]);
  const recipient = word(body?.["recipient"]);
  const maxFee = units(header?.["maxFee"]);
  const sponsorRef = word(header?.["sponsorRef"]);
  const feeMode = header?.["feeMode"];
  if (amount === null || recipient === null || maxFee === null) {
    return null;
  }
  const sponsored =
    feeMode === 1 && cover !== null && sponsorRef === lower(cover.allowanceId);
  if (feeMode === 1 && !sponsored) {
    return null;
  }
  return {
    amountRaw: amount.toString(),
    amount: plainAmount(amount),
    recipientEnd: recipient.slice(-8),
    sponsor: sponsored
      ? { address: lower(cover.sponsor), refEnd: sponsorRef.slice(-4) }
      : null,
    maxFeeRaw: maxFee.toString(),
    maxFee: plainAmount(maxFee),
  };
}

/**
 * Send's check 9: a transaction this browser sent from the same wallet
 * that no block holds yet. The gateway drafts at the chain's next number
 * for the wallet and doesn't count waiting transactions, so one signed now
 * would take the same number, and only one of the two could go through.
 * `states`: the state of each transaction this browser sent from the
 * wallet that hasn't expired, undefined while it is read.
 */
export function earlierWaits(
  states: readonly (TxState | undefined)[]
): Say | null {
  if (states.includes("waiting")) {
    return say("bad", "transactions.send.earlier.waiting");
  }
  if (states.includes(undefined)) {
    return say("dim", "transactions.send.earlier.checking");
  }
  return null;
}
