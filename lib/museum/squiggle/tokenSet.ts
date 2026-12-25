/*
 * The Chromie Squiggle token set: every token's hash and mint, read from the
 * original Art Blocks contract and kept by the Museum on IPFS. The site reads
 * the file by CID and checks its SHA-256 before using it.
 */

export const TOKEN_SET_SCHEMA = "6529NM_CHROMIE_SQUIGGLE_TOKEN_SET_V1";

/** Chromie Squiggle's contract, the original Art Blocks contract. */
export const SQUIGGLE_CONTRACT = "0x059edd72cd353df5106d2b9cc5ab83a52287ac3a";
export const SQUIGGLE_COUNT = 10_000;
/** The token the Museum holds. */
export const MUSEUM_TOKEN = 6529;

export type SquigglePhase = "public" | "reserved";

/** One token's mint, as the chain records it. */
export interface SquiggleMint {
  readonly block: number;
  /** Seconds since 1970, UTC, of the mint's block. */
  readonly unix: number;
  readonly transaction: string;
  readonly transactionIndex: number;
  readonly logIndex: number;
  /** The Mint event's `_to`: the address the token went to. */
  readonly recipient: string;
  /** The transaction's sender. */
  readonly sender: string;
  /** `purchase`, `purchaseTo`, or another function's selector. */
  readonly method: string;
  /** What the mint paid, in wei, from the Mint event. */
  readonly valueWei: string;
}

export interface SquiggleToken {
  readonly tokenId: number;
  readonly hash: string;
  readonly mint: SquiggleMint;
  /** Minted before the pause transaction (public) or after it (reserved). */
  readonly phase: SquigglePhase;
}

export interface SquigglePause {
  readonly transaction: string;
  readonly block: number;
  readonly transactionIndex: number;
  readonly unix: number;
  /** The address that sent the pause: the project's artist address. */
  readonly sender: string | null;
}

/** One mint on the original contract, in chain order. */
export interface LaunchMint {
  readonly projectId: number;
  readonly tokenId: number;
  readonly block: number;
  readonly transactionIndex: number;
  readonly logIndex: number;
  readonly unix: number;
  readonly transaction: string;
  readonly recipient: string;
  readonly valueWei: string;
}

/** A project added to the original contract on 27 November 2020. */
export interface LaunchProject {
  readonly projectId: number;
  readonly name: string;
  readonly artist: string;
  /** The addProject transaction. */
  readonly added: {
    readonly block: number;
    readonly unix: number;
    readonly transaction: string;
  };
  readonly maxInvocations: number;
  /** Tokens of the project minted before midnight UTC. */
  readonly mintedOnDay: number;
  readonly firstMint: LaunchMint;
  readonly lastMintOnDay: LaunchMint;
}

/** Art Blocks' first day, from the chain. */
export interface SquiggleLaunch {
  readonly dayStartUnix: number;
  readonly dayEndUnix: number;
  readonly projects: readonly LaunchProject[];
  /** The contract's first mints, in chain order (block, then log). */
  readonly firstMints: readonly LaunchMint[];
}

export interface SquiggleTokenSet {
  readonly evidenceBlock: number;
  readonly evidenceUnix: number;
  readonly scriptSha256: string;
  readonly pause: SquigglePause;
  /** Indexed by token id, 0 to 9,999. */
  readonly tokens: readonly SquiggleToken[];
  /** Day 0 on the contract; null in a file without it. */
  readonly launch: SquiggleLaunch | null;
}

const FIELDS = [
  "token_id",
  "hash",
  "block",
  "unix",
  "transaction",
  "transaction_index",
  "log_index",
  "recipient",
  "sender",
  "method",
  "value_wei",
  "phase",
] as const;

const HASH = /^0x[0-9a-f]{64}$/u;
const ADDRESS = /^0x[0-9a-f]{40}$/u;
const WEI = /^\d{1,40}$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`token set: ${label} is not a whole number`);
  }
  return value;
}

function text(value: unknown, pattern: RegExp, label: string): string {
  if (typeof value !== "string" || !pattern.test(value)) {
    throw new Error(`token set: ${label} is malformed`);
  }
  return value;
}

function launchMint(value: unknown, label: string): LaunchMint {
  if (!isRecord(value)) throw new Error(`token set: ${label} is malformed`);
  return {
    projectId: integer(value["project_id"], `${label} project`),
    tokenId: integer(value["token_id"], `${label} token`),
    block: integer(value["block"], `${label} block`),
    transactionIndex: integer(value["transaction_index"], `${label} index`),
    logIndex: integer(value["log_index"], `${label} log`),
    unix: integer(value["unix"], `${label} time`),
    transaction: text(value["transaction"], HASH, `${label} transaction`),
    recipient: text(value["recipient"], ADDRESS, `${label} recipient`),
    valueWei: text(value["value_wei"], WEI, `${label} value`),
  };
}

function parseLaunch(value: unknown): SquiggleLaunch | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) throw new Error("token set: launch is malformed");
  const projects = value["projects"];
  const firstMints = value["first_mints"];
  if (!Array.isArray(projects) || !Array.isArray(firstMints)) {
    throw new Error("token set: launch is malformed");
  }
  return {
    dayStartUnix: integer(value["day_start_unix"], "launch day start"),
    dayEndUnix: integer(value["day_end_unix"], "launch day end"),
    projects: projects.map((project: unknown, index) => {
      if (!isRecord(project) || !isRecord(project["added"])) {
        throw new Error(`token set: launch project ${index} is malformed`);
      }
      const added = project["added"];
      const name = project["name"];
      const artist = project["artist"];
      if (typeof name !== "string" || typeof artist !== "string") {
        throw new Error(`token set: launch project ${index} name`);
      }
      return {
        projectId: integer(project["project_id"], `launch project ${index}`),
        name,
        artist,
        added: {
          block: integer(added["block"], `launch project ${index} block`),
          unix: integer(added["unix"], `launch project ${index} time`),
          transaction: text(
            added["transaction"],
            HASH,
            `launch project ${index} transaction`
          ),
        },
        maxInvocations: integer(
          project["max_invocations"],
          `launch project ${index} size`
        ),
        mintedOnDay: integer(
          project["minted_on_day"],
          `launch project ${index} count`
        ),
        firstMint: launchMint(project["first_mint"], `launch ${index} first`),
        lastMintOnDay: launchMint(
          project["last_mint_on_day"],
          `launch ${index} last`
        ),
      };
    }),
    firstMints: firstMints.map((mint: unknown, index) =>
      launchMint(mint, `launch mint ${index}`)
    ),
  };
}

/**
 * The token set from the parsed JSON file, checked row by row: exactly
 * 10,000 tokens in order, each with a well-formed hash and mint. Throws on
 * anything else, so a page never shows half a file.
 */
export function parseTokenSet(root: unknown): SquiggleTokenSet {
  if (!isRecord(root) || root["schema"] !== TOKEN_SET_SCHEMA) {
    throw new Error("token set: unknown schema");
  }
  if (
    typeof root["contract"] !== "string" ||
    root["contract"].toLowerCase() !== SQUIGGLE_CONTRACT ||
    root["project_id"] !== 0
  ) {
    throw new Error("token set: not Chromie Squiggle");
  }
  const fields = root["fields"];
  if (
    !Array.isArray(fields) ||
    fields.length !== FIELDS.length ||
    FIELDS.some((name, index) => fields[index] !== name)
  ) {
    throw new Error("token set: unexpected fields");
  }
  const pause = root["pause"];
  const script = root["script"];
  if (!isRecord(pause) || !isRecord(script)) {
    throw new Error("token set: pause or script missing");
  }
  const rows = root["tokens"];
  if (!Array.isArray(rows) || rows.length !== SQUIGGLE_COUNT) {
    throw new Error("token set: not 10,000 tokens");
  }
  const tokens: SquiggleToken[] = rows.map((value: unknown, index) => {
    if (!Array.isArray(value) || value.length !== FIELDS.length) {
      throw new Error(`token set: row ${index} is malformed`);
    }
    const row: readonly unknown[] = value;
    const tokenId = integer(row[0], `row ${index} token`);
    if (tokenId !== index)
      throw new Error(`token set: row ${index} out of order`);
    const phase = row[11];
    if (phase !== "public" && phase !== "reserved") {
      throw new Error(`token set: row ${index} phase`);
    }
    return {
      tokenId,
      hash: text(row[1], HASH, `row ${index} hash`),
      mint: {
        block: integer(row[2], `row ${index} block`),
        unix: integer(row[3], `row ${index} time`),
        transaction: text(row[4], HASH, `row ${index} transaction`),
        transactionIndex: integer(row[5], `row ${index} transaction index`),
        logIndex: integer(row[6], `row ${index} log index`),
        recipient: text(row[7], ADDRESS, `row ${index} recipient`),
        sender: text(row[8], ADDRESS, `row ${index} sender`),
        method: text(row[9], /^[A-Za-z0-9]{1,32}$/u, `row ${index} method`),
        valueWei: text(row[10], WEI, `row ${index} value`),
      },
      phase,
    };
  });
  return {
    evidenceBlock: integer(root["evidence_block"], "evidence block"),
    evidenceUnix: integer(root["evidence_unix"], "evidence time"),
    scriptSha256: text(script["sha256"], /^[0-9a-f]{64}$/u, "script sha256"),
    pause: {
      transaction: text(pause["transaction"], HASH, "pause transaction"),
      block: integer(pause["block"], "pause block"),
      transactionIndex: integer(pause["transaction_index"], "pause index"),
      unix: integer(pause["unix"], "pause time"),
      sender:
        pause["sender"] === undefined
          ? null
          : text(pause["sender"], ADDRESS, "pause sender"),
    },
    tokens,
    launch: parseLaunch(root["launch"]),
  };
}

/**
 * What the explorer needs in the browser, small enough to send whole: every
 * hash (the pictures and traits come from it), the mint time and the phase.
 */
export interface SquiggleIndex {
  /** The token set's CID on IPFS. */
  readonly cid: string;
  /** 10,000 hashes without `0x`, joined: 640,000 hex digits. */
  readonly hashes: string;
  /** Mint times, seconds since 1970, by token id. */
  readonly minted: readonly number[];
  /** "p" or "r" per token id: public mint or reserved. */
  readonly phases: string;
  /** The pause transaction's block time. */
  readonly pauseUnix: number;
}

export function squiggleIndex(
  set: SquiggleTokenSet,
  cid: string
): SquiggleIndex {
  return {
    cid,
    hashes: set.tokens.map((token) => token.hash.slice(2)).join(""),
    minted: set.tokens.map((token) => token.mint.unix),
    phases: set.tokens
      .map((token) => (token.phase === "public" ? "p" : "r"))
      .join(""),
    pauseUnix: set.pause.unix,
  };
}

/** Token `id`'s hash from an index, `0x`-prefixed. */
export function indexHash(index: SquiggleIndex, id: number): string {
  return `0x${index.hashes.slice(id * 64, id * 64 + 64)}`;
}

/** Whether an index sent to the browser is whole and well formed. */
export function isSquiggleIndex(value: unknown): value is SquiggleIndex {
  if (!isRecord(value)) return false;
  const { cid, hashes, minted, phases, pauseUnix } = value;
  return (
    typeof cid === "string" &&
    typeof hashes === "string" &&
    hashes.length === SQUIGGLE_COUNT * 64 &&
    /^[0-9a-f]+$/u.test(hashes) &&
    Array.isArray(minted) &&
    minted.length === SQUIGGLE_COUNT &&
    minted.every((time) => Number.isSafeInteger(time)) &&
    typeof phases === "string" &&
    /^[pr]{10000}$/u.test(phases) &&
    typeof pauseUnix === "number"
  );
}
