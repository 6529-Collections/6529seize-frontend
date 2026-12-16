import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";

/**
 * The 6529 Network's proxy TDH reads (`/v1/ptdh/...`), through the public
 * chain gateway. Amounts are decimal strings (uint64 on the chain); days are
 * TDH day numbers, UTC day numbers from 1 Jan 1970.
 */

export type PtdhStatus = "pending" | "active" | "ended";

/** Who granted or holds proxy TDH: an identity, or one wallet on its own. */
export interface PtdhParty {
  readonly kind: "identity" | "wallet";
  readonly principalId: Hex | null;
  readonly wallet: Hex | null;
}

/** What a grant covers, as the node words its scope. */
export interface PtdhScope {
  readonly scopeId: Hex;
  readonly flags: number;
  /** All votes and ratings. */
  readonly unlimited: boolean;
  readonly nic: boolean;
  readonly repAnyCategory: boolean;
  readonly repCategories: readonly {
    readonly id: Hex;
    readonly name: string | null;
  }[];
  readonly waveRepAnyWave: boolean;
  readonly waveRepWaves: readonly Hex[];
  readonly allDecisions: boolean;
  readonly waves: readonly Hex[];
  readonly decisions: readonly Hex[];
  /** What the grant counts in. */
  readonly families: {
    readonly rep: boolean;
    readonly nic: boolean;
    readonly waveRep: boolean;
    readonly decisions: boolean;
  };
}

export interface PtdhGrant {
  readonly grantId: Hex;
  /** Its place in the grantor's list, the by-grantor pages' cursor. */
  readonly index: number;
  readonly grantor: Hex;
  readonly grantee: PtdhParty;
  readonly status: PtdhStatus;
  readonly amount: string;
  readonly held: string;
  readonly used: {
    readonly rep: string;
    readonly nic: string;
    readonly waveRep: string;
  };
  readonly endDay: number;
  readonly settleDay: number;
  readonly cutDay: number;
  /** For a grant that covered votes: whether its votes have stopped. */
  readonly votesEnded: boolean;
  readonly scope: PtdhScope;
}

/**
 * What an identity or a wallet granted and holds in all (the node's `gave`
 * and `holds`). The node answers this for any well-formed id, with zeros
 * for one that has none, so a zero summary never says whether an identity
 * exists.
 */
export interface PtdhHolder {
  readonly holder: PtdhParty;
  readonly gave: {
    readonly grants: number;
    readonly unlimited: string;
    readonly unlimitedHeld: string;
    readonly allDecisions: string;
    readonly allDecisionsHeld: string;
    readonly decisionPeak: string;
    readonly rep: string;
    readonly nic: string;
    readonly waveRep: string;
    readonly used: {
      readonly rep: string;
      readonly nic: string;
      readonly waveRep: string;
    };
    readonly narrowKeys: number;
  };
  readonly holds: {
    readonly unlimited: string;
    readonly allDecisions: string;
    readonly inKeys: number;
    readonly receivingMask: number;
  };
  readonly checkedDay: number;
}

/**
 * An answer the page can't use: none at all, a grant it doesn't describe in
 * full, or one that names another identity, wallet or grant than the one
 * asked for.
 */
export class PtdhAnswerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PtdhAnswerError";
  }
}

/**
 * A grant list longer than the page reads (MAX_PAGES full pages). Reading
 * again won't help, so the page says so instead of offering Try again.
 */
export class PtdhTooManyError extends PtdhAnswerError {
  constructor() {
    super("The 6529 Network listed more grants than this page can read.");
    this.name = "PtdhTooManyError";
  }
}

/** The node's largest page (chain-api ptdh.rs MAX_PAGE). */
export const PTDH_PAGE_SIZE = 500;
/** maxGrantsPerGrantor is 4,096, so 20 pages hold any list with room over. */
const MAX_PAGES = 20;

const HEAD = { at: "head" } as const;
const lower = (value: string): string => value.toLowerCase();
const isWallet = (id: Hex): boolean => id.length === 42;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isStringOrNull = (value: unknown): boolean =>
  value === null || isString(value);
const isStringList = (value: unknown): boolean =>
  Array.isArray(value) && value.every(isString);
const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean";

const STATUSES: readonly unknown[] = ["pending", "active", "ended"];
const SCOPE_FLAGS = [
  "unlimited",
  "allDecisions",
  "repAnyCategory",
  "nic",
  "waveRepAnyWave",
] as const;
const SCOPE_LISTS = ["waveRepWaves", "waves", "decisions"] as const;
const FAMILIES = ["rep", "nic", "waveRep", "decisions"] as const;

/**
 * Whether `scope` has the flags, lists and families a grant's words are read
 * from. A flag must be true or false: a missing one, or the string "false",
 * would change the words.
 */
function isScope(scope: unknown): boolean {
  if (!isRecord(scope)) {
    return false;
  }
  const categories = scope["repCategories"];
  const families = scope["families"];
  return (
    SCOPE_FLAGS.every((key) => isBoolean(scope[key])) &&
    Array.isArray(categories) &&
    categories.every(
      (category) =>
        isRecord(category) &&
        isString(category["id"]) &&
        isStringOrNull(category["name"])
    ) &&
    SCOPE_LISTS.every((key) => isStringList(scope[key])) &&
    isRecord(families) &&
    FAMILIES.every((key) => isBoolean(families[key]))
  );
}

/**
 * Whether `row` is a grant the page can show: the fields it pages, sorts and
 * words it by, a grantee party, and a scope with its flags, lists and
 * families.
 */
function isGrant(row: unknown): row is PtdhGrant {
  if (!isRecord(row)) {
    return false;
  }
  const grantee = row["grantee"];
  return (
    isString(row["grantId"]) &&
    isString(row["grantor"]) &&
    typeof row["index"] === "number" &&
    STATUSES.includes(row["status"]) &&
    isString(row["amount"]) &&
    typeof row["endDay"] === "number" &&
    isBoolean(row["votesEnded"]) &&
    isRecord(grantee) &&
    (grantee["kind"] === "identity" || grantee["kind"] === "wallet") &&
    isStringOrNull(grantee["principalId"]) &&
    isStringOrNull(grantee["wallet"]) &&
    isScope(row["scope"])
  );
}

/**
 * Whether `party` is the identity or wallet `id` names. Anything but a party
 * object is not.
 */
function partyIs(party: unknown, id: Hex): boolean {
  if (!isRecord(party)) {
    return false;
  }
  const named = isWallet(id) ? party["wallet"] : party["principalId"];
  return (
    party["kind"] === (isWallet(id) ? "wallet" : "identity") &&
    typeof named === "string" &&
    lower(named) === lower(id)
  );
}

/**
 * Every page of a grant list, each row checked for the fields the page reads
 * and against the id asked for. A page shorter than the node's largest is the
 * last.
 */
async function allGrants(
  path: string,
  cursorOf: (row: PtdhGrant) => string,
  belongs: (row: PtdhGrant) => boolean,
  signal: AbortSignal | undefined
): Promise<PtdhGrant[]> {
  const rows: PtdhGrant[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    // A 2xx with no JSON or no data reads as undefined, and data: null as
    // null. As for holder(), anything but a list is no answer; an empty list
    // is no grants.
    const batch = await chainGatewayGet<unknown>(path, {
      signal,
      query: { ...HEAD, limit: PTDH_PAGE_SIZE, after },
    });
    if (!Array.isArray(batch)) {
      throw new PtdhAnswerError("The 6529 Network sent no answer.");
    }
    let last: PtdhGrant | undefined;
    for (const row of batch) {
      if (!isGrant(row)) {
        throw new PtdhAnswerError(
          "The 6529 Network answered with a grant it didn't describe in full."
        );
      }
      if (!belongs(row)) {
        throw new PtdhAnswerError(
          "The 6529 Network answered with a grant for someone else."
        );
      }
      rows.push(row);
      last = row;
    }
    if (batch.length < PTDH_PAGE_SIZE || last === undefined) {
      return rows;
    }
    after = cursorOf(last);
  }
  throw new PtdhTooManyError();
}

export const ptdhGateway = {
  /** The grants an identity made, oldest first. */
  grantsByGiver: (principalId: Hex, signal?: AbortSignal) =>
    allGrants(
      `/v1/ptdh/grants/by-grantor/${lower(principalId)}`,
      (row) => String(row.index),
      (row) => lower(row.grantor) === lower(principalId),
      signal
    ),

  /**
   * The grants an identity holds, or a wallet holds on its own, by grant id.
   * An identity's wallets each read their own.
   */
  grantsByHolder: (holder: Hex, signal?: AbortSignal) =>
    allGrants(
      `/v1/ptdh/grants/by-grantee/${lower(holder)}`,
      (row) => lower(row.grantId),
      (row) => partyIs(row.grantee, holder),
      signal
    ),

  /** What an identity or a wallet granted and holds in all. */
  holder: async (id: Hex, signal?: AbortSignal): Promise<PtdhHolder> => {
    // A 2xx with no JSON or no data reads as undefined, and data: null as
    // null. Anything but an object with a holder object is no answer.
    const summary = await chainGatewayGet<unknown>(
      `/v1/ptdh/holders/${lower(id)}`,
      { signal, query: HEAD }
    );
    if (!isRecord(summary) || !isRecord(summary["holder"])) {
      throw new PtdhAnswerError("The 6529 Network sent no answer.");
    }
    if (!partyIs(summary["holder"], id)) {
      throw new PtdhAnswerError(
        "The 6529 Network answered for another identity or wallet."
      );
    }
    return summary as unknown as PtdhHolder;
  },
};
