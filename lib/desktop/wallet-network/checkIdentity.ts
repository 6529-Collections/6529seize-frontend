/**
 * Body rules of the identity operations: creating an identity, claiming a
 * handle, saving identity details, REP and NIC ratings, session-key grants
 * and their revocation, a wallet leaving, the first signature of a join and
 * the cancel of a waiting change.
 */

import type { Address, Hex } from "viem";
import { displayHandle } from "@/helpers/chainHandle";
import {
  isNetworkCategoryName as isRepCategoryName,
  isNetworkCid as isPhase1Cid,
  isNetworkHandle as isHandle,
  isNetworkClaimName,
  networkCategoryId as repCategoryId,
  networkKeyId as publicKeyId,
} from "./rules";
import { NETWORK_FEE_ASSET, NETWORK_GRANT_OPS, NETWORK_LIMITS } from "./table";
import {
  address,
  bytes,
  cid,
  fail,
  fixedBytes,
  int64,
  isZeroWord,
  list,
  struct,
  text,
  uint,
  word,
  ZERO_ADDRESS,
  type BodyResult,
  type Json,
  type NetworkHeader,
  type NetworkTitle,
} from "./checkValues";

export function identityCreate(body: Json): BodyResult {
  const handle = text(body["handle"]);
  const docCid = bytes(body["profileDocCid"]);
  const ok =
    fixedBytes(body["legacyId"], 16) === `0x${"00".repeat(16)}` &&
    (handle === "" || isHandle(handle)) &&
    (docCid === "0x" || isPhase1Cid(docCid));
  if (!ok) return fail();
  return handle === ""
    ? { title: "IdentityCreate.noHandle", summary: {} }
    : { title: "IdentityCreate", summary: { handle } };
}

export function handleClaim(body: Json, ruleVersion: bigint): BodyResult {
  const handle = text(body["handle"]);
  const current = text(body["expectedCurrent"]);
  if (
    !isNetworkClaimName(handle, ruleVersion) ||
    (current !== "" && !isNetworkClaimName(current, ruleVersion))
  ) {
    return fail();
  }
  const name = displayHandle(handle);
  return current === ""
    ? { title: "HandleClaim.first", summary: { handle: name } }
    : {
        title: "HandleClaim",
        summary: { handle: name, current: displayHandle(current) },
      };
}

export function profileReplace(body: Json): BodyResult {
  const expected = uint(body["expectedVersion"], 32);
  cid(body["docCid"]);
  return {
    title: "ProfileReplace",
    summary: { version: (expected + 1n).toString() },
  };
}

const RATING_REP = 1n;
const RATING_NIC = 2n;
const TARGET_IDENTITY = 1n;
const TARGET_WAVE = 2n;

/**
 * A REP rating names its category by name and id, except 6529.io's
 * uncategorised wave REP (no name, id zero).
 */
function repTitle(
  targetKind: bigint,
  category: Hex,
  categoryName: string
): Extract<NetworkTitle, `RatingSet.${string}`> {
  const wave = targetKind === TARGET_WAVE;
  if (wave && categoryName === "" && isZeroWord(category)) {
    return "RatingSet.waveRepNoCategory";
  }
  const named =
    isRepCategoryName(categoryName) && repCategoryId(categoryName) === category;
  if (!named) return fail();
  return wave ? "RatingSet.waveRep" : "RatingSet.rep";
}

export function ratingSet(
  body: Json,
  principal: Hex | null
): BodyResult & {
  readonly title: Extract<NetworkTitle, `RatingSet.${string}`>;
} {
  const matter = uint(body["matter"], 8);
  const targetKind = uint(body["targetKind"], 8);
  const target = word(body["target"]);
  const category = word(body["category"]);
  const categoryName = text(body["categoryName"]);
  const value = int64(body["value"]);
  uint(body["priorVersion"], 64);
  const targetOk =
    !isZeroWord(target) &&
    (targetKind === TARGET_WAVE ||
      (targetKind === TARGET_IDENTITY && target !== principal));
  if (!targetOk) return fail();
  if (matter === RATING_NIC) {
    if (targetKind !== TARGET_IDENTITY || !isZeroWord(category)) return fail();
    if (categoryName !== "") return fail();
    return {
      title: "RatingSet.nic",
      summary: { target, value: value.toString() },
    };
  }
  if (matter !== RATING_REP) return fail();
  return {
    title: repTitle(targetKind, category, categoryName),
    summary: { target, category: categoryName, value: value.toString() },
  };
}

const GRANTEE_KEY = 1n;
const SESSION_KEY_TYPE = 2n;
const ACCEPT_NONE = 1n;
const BUDGET_FEE = 4n;
const BUDGET_KINDS = [1n, 2n, BUDGET_FEE] as const;

export function capabilityGrant(body: Json, header: NetworkHeader): BodyResult {
  const grantee = word(body["grantee"]);
  const publicKey = bytes(body["granteePublicKey"]);
  const ops = list(body["ops"]).map((op) => Number(uint(op, 16)));
  const scopes = list(body["scopes"]);
  const budgets = list(body["budgets"]).map((entry) => {
    const budget = struct(entry, ["kind", "assetId", "limit"]);
    return {
      kind: uint(budget["kind"], 8),
      assetId: word(budget["assetId"]),
      limit: uint(budget["limit"], 128),
    };
  });
  const expiresAt = uint(body["expiresAt"], 64);
  const ascending = ops.every(
    (op, index) => index === 0 || op > (ops[index - 1] ?? 0)
  );
  // Exactly REP and NIC (no asset, up to RATING_SET's bound) and FEE (an
  // asset, up to the cap), in that order.
  const [rep, nic, fee] = budgets;
  const budgetsOk =
    budgets.length === BUDGET_KINDS.length &&
    budgets.every(
      (budget, index) =>
        budget.kind === BUDGET_KINDS[index] &&
        budget.limit > 0n &&
        (budget.kind === BUDGET_FEE
          ? budget.assetId === NETWORK_FEE_ASSET &&
            budget.limit <= NETWORK_LIMITS.grantFeeBudget
          : isZeroWord(budget.assetId) &&
            budget.limit <= NETWORK_LIMITS.grantRatingBudget)
    );
  const ok =
    uint(body["granteeKind"], 8) === GRANTEE_KEY &&
    uint(body["granteeKeyType"], 8) === SESSION_KEY_TYPE &&
    publicKey.length === 2 + 64 &&
    publicKeyId(Number(SESSION_KEY_TYPE), publicKey) === grantee &&
    ops.length > 0 &&
    ascending &&
    ops.every((op) => (NETWORK_GRANT_OPS as readonly number[]).includes(op)) &&
    uint(body["flags"], 16) === 0n &&
    scopes.length === 0 &&
    budgetsOk &&
    uint(body["notBefore"], 64) === 0n &&
    uint(body["acceptMode"], 8) === ACCEPT_NONE &&
    expiresAt > header.notBefore &&
    expiresAt <= header.expiresAt + NETWORK_LIMITS.grantLifetimeMs;
  if (!ok || rep === undefined || nic === undefined || fee === undefined) {
    return fail();
  }
  return {
    title: "CapabilityGrant",
    summary: { key: grantee },
    grant: {
      ops,
      expiresAtMs: expiresAt,
      repBudget: rep.limit,
      nicBudget: nic.limit,
      feeBudget: fee.limit,
      feeAsset: fee.assetId,
    },
  };
}

export function capabilityRevoke(body: Json): BodyResult {
  const grantId = word(body["grantId"]);
  uint(body["expectedVersion"], 32);
  if (uint(body["p2pSeqCutoff"], 64) !== 0n) return fail();
  return { title: "CapabilityRevoke", summary: { grant: grantId } };
}

/**
 * IDENTITY_REMOVE (0x0110) as the website writes it ("Leave this
 * identity"): the signing wallet takes itself out of its identity. Never
 * another wallet: the website removes only the signing wallet, so a
 * signature here can't take a wallet away from anyone else (the 6529
 * Network itself may let a wallet propose removing another one).
 */
export function identityRemove(body: Json, wallet: Address): BodyResult {
  const leaving = address(body["wallet"]);
  if (leaving !== wallet.toLowerCase()) return fail();
  return { title: "IdentityRemove", summary: { wallet: leaving } };
}

/**
 * IDENTITY_JOIN (0x010F), the first of its two signatures, as the website
 * writes it (`draftJoin`): the identity's own wallet asks for another,
 * non-zero wallet to join. The joining wallet's own signature (the header
 * then names the identity's wallet, not it) is never forwarded: it signs on
 * 6529.io. The browser page names the joining wallet in full and asks the
 * user to confirm that they control it before it offers to sign.
 */
export function identityJoin(body: Json, wallet: Address): BodyResult {
  const joining = address(body["wallet"]);
  if (joining === ZERO_ADDRESS || joining === wallet.toLowerCase()) {
    return fail();
  }
  return {
    title: "IdentityJoin",
    summary: { wallet: joining },
    joining,
  };
}

/**
 * POLICY_CANCEL's kind for a waiting change of the identity control rule
 * (`CANCEL_CONTROL` in `identityOps.ts`).
 */
const CANCEL_CONTROL = 4n;

/**
 * POLICY_CANCEL (0x010B) kind 4 as the identity page writes it
 * (`controlCancel`): one of the identity's wallets cancels a change that
 * waits under the identity control rule (a wallet joining, another wallet's
 * removal, or the identity's first signing rules), named by its non-zero
 * id. Never kinds 1 to 3 (signing-rule changes, recoveries and
 * shared-account proposals). The 6529 Network decides whether the change
 * still waits and who may cancel it; the id is a derived hash, so the
 * page reads the identity's waiting changes to say which one it is.
 */
export function policyCancel(body: Json): BodyResult {
  const change = word(body["proposalId"]);
  if (uint(body["kind"], 8) !== CANCEL_CONTROL || isZeroWord(change)) {
    return fail();
  }
  return { title: "PolicyCancel", summary: { change } };
}
