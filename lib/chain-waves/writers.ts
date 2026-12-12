import { concat, keccak256, pad, stringToBytes, toHex, type Hex } from "viem";
import type { Config } from "wagmi";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import {
  OP_POLL_BALLOT_SET,
  OP_RATING_SET,
  OP_VOTE_SET,
  type ChainActor,
} from "@/lib/chain-identity/identityOps";
import {
  ChainOperationError,
  withNonceRedraft,
} from "@/lib/chain-identity/operation";
import type { InBlockAbout } from "./inBlock";
import {
  wavesGateway,
  type ChainDecision,
  type ChainEntry,
  type ChainPoll,
} from "./gateway";
import { readEntryVersions } from "./entryGateway";
import { resolvePoll, resolveWave } from "./ids";
import {
  pollBallotSet,
  pollSelection,
  voteSet,
  waveRatingCategoryId,
  waveRatingSet,
  type ChainOperationRequest,
} from "./ops";
import {
  assertGatewayReady,
  identityOfWallet,
  runChainWrite,
  sessionOrWalletSigning,
  type ChainSigning,
} from "./signing";

/**
 * Votes, poll ballots and wave REP on the 6529 Network. Each is signed by
 * this browser's session key when its grant lists the operation, else by
 * the connected wallet, and returns once a block holds it.
 */

const lower = (value: string): string => value.toLowerCase();

/**
 * Votes, ballots and ratings return once a block holds them with their
 * result known: a later write replaces them, so the wait for finality buys
 * nothing a voter needs.
 */
async function run(
  build: (actor: ChainActor) => ChainOperationRequest,
  signing: ChainSigning,
  signal: AbortSignal | undefined,
  onWalletFee: ((maxFee: bigint) => void) | undefined,
  about: InBlockAbout = {}
): Promise<void> {
  await runChainWrite(build, signing, "included", signal, onWalletFee, about);
}

/** Called with the fee before the wallet signs in place of the session key. */
type OnWalletFee = {
  readonly onWalletFee?: ((maxFee: bigint) => void) | undefined;
};

/** Where a vote on its way is: at the wallet, or sent to the 6529 Network. */
export type ChainVoteStage = "wallet" | "sending";

/**
 * What a vote did: "sent" once a block holds it, or "unchanged" when the
 * amount already was the vote, so nothing was sent.
 */
export type ChainVoteResult = "sent" | "unchanged";

/**
 * `signing` reporting its stage: a wallet's signature says the wallet is
 * asked while its prompt is open, and every signature says the write is
 * being sent once it is signed. The wallet that signs in place of the
 * session key above its fee cap reports the same.
 */
function stagedSigning(
  signing: ChainSigning,
  onStage: ((stage: ChainVoteStage) => void) | undefined
): ChainSigning {
  if (onStage === undefined) {
    return signing;
  }
  const wallet = signing.actor.kind === "wallet";
  return {
    actor: signing.actor,
    signer: {
      keyType: signing.signer.keyType,
      sign: async (draft) => {
        if (wallet) {
          onStage("wallet");
        }
        const signature = await signing.signer.sign(draft);
        onStage("sending");
        return signature;
      },
    },
    walletInstead:
      signing.walletInstead === undefined
        ? undefined
        : stagedSigning(signing.walletInstead, onStage),
  };
}

/** A vote as the chain holds it: its amount, and its version for check 11. */
interface HeldVote {
  readonly amount: bigint;
  /** The vote's updatedHeight; 0 once a vote of 0 removed it. */
  readonly version: number;
}

/**
 * The vote this browser followed into a block on the drop's entry version
 * `entryId`, signed by `wallet` and not refused, when that block is newer
 * than `headVersion`: a vote on a version an edit replaced since is no
 * vote on the latest one. A record kept without its version, by a build
 * from before records kept it, counts only on an entry never edited
 * (`neverEdited`), whose one version it can only be. A head read from a
 * node that hasn't taken that block yet
 * misses it. The transaction is read again first, so a block that wasn't
 * kept, or a
 * vote that went into another block, isn't taken for the chain's: only a
 * transaction a block holds with its result OK counts, at that block's
 * height. A vote of 0 removed the vote (chain-exec `decisions/vote.rs`),
 * so the next one replaces none (version 0). Null with none, or when the
 * follower or the read fails: the head read stands.
 */
async function heldVote(
  dropId: string,
  entryId: Hex,
  wallet: Hex,
  headVersion: number,
  neverEdited: boolean,
  signal: AbortSignal | undefined
): Promise<HeldVote | null> {
  try {
    const { followedInBlock } = await import("./inBlockWatch");
    let newest: {
      readonly txId: Hex;
      readonly amount: number;
      readonly height: number;
    } | null = null;
    for (const record of followedInBlock()) {
      if (
        record.primaryType === "VoteSet" &&
        record.scope === dropId &&
        (record.entry === lower(entryId) ||
          (record.entry === undefined && neverEdited)) &&
        record.wallet === lower(wallet) &&
        record.phase === "in_block" &&
        record.resultName === null &&
        record.amount !== null &&
        record.height > headVersion &&
        (newest === null || record.height > newest.height)
      ) {
        newest = {
          txId: record.txId,
          amount: record.amount,
          height: record.height,
        };
      }
    }
    if (newest === null) {
      return null;
    }
    const tx = await chainGateway.getTx(newest.txId, signal);
    const height = tx?.height;
    if (
      (tx?.status !== "in_block" && tx?.status !== "final") ||
      height === undefined ||
      height <= headVersion
    ) {
      return null;
    }
    const amount = BigInt(newest.amount);
    return { amount, version: amount === 0n ? 0 : height };
  } catch {
    return null;
  }
}

const asBigInt = (value: unknown): bigint | null => {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  return typeof value === "string" && /^-?\d+$/.test(value)
    ? BigInt(value)
    : null;
};

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

/**
 * A clock a little off leaves the edges of a time window to the chain: the
 * page refuses only a write clearly outside it.
 */
const CLOCK_MARGIN_MS = 60_000;

const asNumber = (value: unknown): number | null => {
  const parsed =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Throws, with the sentence the chain would refuse it with, a vote the 6529
 * Network would refuse for what the decision and the entry already say
 * (chain-exec `decisions/vote.rs` checks 2, 5, 6, 8 and 12 to 14). Sent, each
 * would be refused in a block and still pay its fee. A vote taken back to 0
 * from an entry no longer in the running, or a closed decision, is always
 * taken.
 */
function assertVoteTakeable(
  decision: ChainDecision,
  entry: ChainEntry,
  amount: bigint,
  hasPriorVote: boolean,
  nowMs: number
): void {
  const closed = decision.status === "ended" || decision.status === "archived";
  if (amount === 0n && hasPriorVote && (entry.status !== "active" || closed)) {
    return;
  }
  if (decision.status !== "published") {
    refuse("This decision isn't open.");
  }
  if (decision.due) {
    refuse(
      "This decision's result hasn't been counted yet. Anyone can count it with Count the result on the decision."
    );
  }
  const start = asNumber(decision.config["votingStart"]) ?? 0;
  const end = asNumber(decision.config["votingEnd"]) ?? 0;
  if (
    start > nowMs + CLOCK_MARGIN_MS ||
    (end !== 0 && nowMs > end + CLOCK_MARGIN_MS)
  ) {
    refuse("Voting is closed in this decision.");
  }
  if (entry.status === "edited") {
    refuse("This entry was edited. Vote on its latest version instead.");
  }
  if (entry.status !== "active") {
    refuse("This entry no longer takes votes.");
  }
  const min = asBigInt(decision.config["minVote"]);
  const max = asBigInt(decision.config["maxVote"]);
  const cap = asBigInt(decision.config["perEntryCap"]);
  if (amount < 0n && min !== null && min >= 0n) {
    refuse("Negative votes aren't allowed in this decision.");
  }
  if (min !== null && max !== null && (amount < min || amount > max)) {
    refuse("This vote is outside the range this decision allows.");
  }
  const size = amount < 0n ? -amount : amount;
  if (cap !== null && cap !== 0n && size > cap) {
    refuse("This vote is above the limit for one entry.");
  }
}

/**
 * Sets the connected wallet's identity's vote on the entry a drop is to
 * `amount` (absolute, as 6529.io's vote is: a new vote replaces the old
 * one, it doesn't add to it). `onStage` hears the wallet asked and the
 * vote sent. Resolves "sent" once a block holds it, or "unchanged" when
 * `amount` already is the vote.
 */
async function writeChainVoteOnce(
  again: boolean,
  config: Config,
  wallet: Hex,
  input: {
    readonly dropId: string;
    readonly amount: bigint;
    readonly onStage?: ((stage: ChainVoteStage) => void) | undefined;
  } & OnWalletFee,
  signal?: AbortSignal
): Promise<ChainVoteResult> {
  await assertGatewayReady(signal, { signed: again });
  const voter = await identityOfWallet(wallet, signal);
  const versions = await readEntryVersions(input.dropId, signal);
  const entry = versions.latest;
  const decision = await wavesGateway.getDecision(entry.decisionId, signal);
  if (!decision || lower(decision.decisionId) !== lower(entry.decisionId)) {
    throw new ChainOperationError(
      "rejected",
      "This entry's decision isn't on the 6529 Network."
    );
  }
  const budgetScope = asNumber(decision.config["creditScope"]);
  if (budgetScope === null) {
    throw new ChainOperationError(
      "rejected",
      "The 6529 Network didn't give this decision's credit scope."
    );
  }
  const votes = await wavesGateway.getVoterVotes(
    decision.decisionId,
    voter.principalId,
    signal
  );
  const prior = votes?.votes.find(
    (vote) => lower(vote.entryId) === lower(entry.entryId)
  );
  // The chain takes a vote only against the version it replaces (VOTE_SET
  // check 11): a vote this browser saw a block take that the head read
  // missed is the one replaced.
  const headVersion = prior?.updatedHeight ?? 0;
  const held = await heldVote(
    input.dropId,
    entry.entryId,
    wallet,
    headVersion,
    versions.edited.length === 0,
    signal
  );
  const current = held?.amount ?? asBigInt(prior?.value) ?? 0n;
  // A vote equal to the current one changes nothing: the chain writes
  // nothing for it but still charges the fee, so nothing is sent.
  if (current === input.amount) {
    return "unchanged";
  }
  assertVoteTakeable(
    decision,
    entry,
    input.amount,
    held === null ? prior !== undefined : held.amount !== 0n,
    Date.now()
  );
  const signing = await sessionOrWalletSigning(
    config,
    wallet,
    voter.principalId,
    OP_VOTE_SET
  );
  await run(
    (actor) =>
      voteSet(voter.principalId, actor, {
        decisionId: decision.decisionId,
        expectedConfigVersion: decision.configVersion,
        entryId: entry.entryId,
        amount: input.amount,
        priorVoteVersion: held?.version ?? headVersion,
        budgetScope,
      }),
    stagedSigning(signing, input.onStage),
    signal,
    input.onWalletFee,
    // The drop and the vote, to show it until 6529.io's list has it, and
    // the entry version it is on.
    {
      scope: input.dropId,
      entry: entry.entryId,
      amount: Number(input.amount),
    }
  );
  return "sent";
}

/**
 * A TDH cluster above 16 wallets is read as a cluster of each wallet alone
 * (chain-exec `tdh::as_read`): the ballot is kept under that wallet's own
 * cid, `H("6529.TdhIdentity.v1", [w])`, an `address[]` encoded as
 * `abi.encode` does.
 */
const CLUSTER_MAX = 16;
export const loneClusterCid = (wallet: Hex): Hex =>
  keccak256(
    concat([
      keccak256(stringToBytes("6529.TdhIdentity.v1")),
      pad(toHex(64)),
      pad(toHex(1)),
      pad(wallet),
    ])
  );

interface BallotThrough {
  readonly wallet: Hex;
  readonly cid: Hex;
  /** The TDH the chain reads for the ballot; null off the snapshot day. */
  readonly tdh: bigint | null;
}

/**
 * The wallet a ballot goes through: the connected wallet, else the
 * identity's next, whose cluster holds TDH on the poll's day and, where it
 * can be read, at least the poll's least TDH. Above 16 wallets each wallet
 * is read alone, so another wallet of the identity may qualify where the
 * connected one doesn't.
 */
async function ballotWallet(
  wallet: Hex,
  identity: ChainIdentity,
  snapshotDay: number,
  minTdh: bigint,
  signal?: AbortSignal
): Promise<BallotThrough> {
  const candidates = [
    wallet,
    ...identity.wallets.filter((item) => lower(item) !== lower(wallet)),
  ];
  let below: BallotThrough | null = null;
  for (const candidate of candidates) {
    const through = await throughWallet(candidate, snapshotDay, signal);
    if (through && (through.tdh === null || through.tdh >= minTdh)) {
      return through;
    }
    below ??= through;
  }
  if (below) {
    return below;
  }
  throw new ChainOperationError(
    "rejected",
    "None of this identity's wallets holds TDH, so it has no ballot in this poll."
  );
}

/** How a ballot through `wallet` is counted, or null when it holds no TDH. */
async function throughWallet(
  wallet: Hex,
  snapshotDay: number,
  signal?: AbortSignal
): Promise<BallotThrough | null> {
  // The poll counts the cluster on its snapshot day; a node keeps the
  // latest two days, so an older poll reads today's list instead.
  const onDay = await wavesGateway.getTdhDayWallet(snapshotDay, wallet, signal);
  const leaf =
    onDay === undefined
      ? (await wavesGateway.getTdhWallet(wallet, signal))?.leaf
      : onDay;
  if (!leaf) {
    return null;
  }
  const alone = leaf.walletCount > CLUSTER_MAX;
  const readTdh = alone ? leaf.walletTdh : leaf.identityTdh;
  return {
    wallet,
    cid: alone ? loneClusterCid(wallet) : leaf.cid,
    tdh: onDay === undefined ? null : asBigInt(readTdh),
  };
}

/**
 * Throws a ballot the 6529 Network would refuse for what the poll already
 * says (chain-exec `handlers/polls.rs` checks 2 and 7), before anything is
 * signed.
 */
function assertBallotTakeable(
  poll: ChainPoll,
  selection: number,
  nowMs: number
): void {
  if (
    poll.status === "closed" ||
    (poll.closeTime > 0 && nowMs >= poll.closeTime + CLOCK_MARGIN_MS)
  ) {
    refuse("This poll is closed.");
  }
  const options = poll.optionCount;
  const above = options < 32 && selection >>> options !== 0;
  let chosen = 0;
  for (let bits = selection; bits !== 0; bits >>>= 1) {
    chosen += bits & 1;
  }
  if (above || chosen > poll.maxChoices) {
    refuse("That's more options than this poll allows.");
  }
}

/**
 * Sets the identity's ballot in a drop's poll to `optionNumbers` (6529.io's
 * option numbers, from 1). The ballot belongs to the TDH cluster; the last
 * one set stands.
 */
async function writeChainPollBallotOnce(
  again: boolean,
  config: Config,
  wallet: Hex,
  input: {
    readonly pollId: string;
    readonly optionNumbers: readonly number[];
  } & OnWalletFee,
  signal?: AbortSignal
): Promise<void> {
  await assertGatewayReady(signal, { signed: again });
  const voter = await identityOfWallet(wallet, signal);
  const poll = await resolvePoll(input.pollId, signal);
  const selection = pollSelection(input.optionNumbers);
  assertBallotTakeable(poll, selection, Date.now());
  const minTdh = asBigInt(poll.minTdh) ?? 0n;
  const through = await ballotWallet(
    wallet,
    voter,
    poll.snapshotDay,
    minTdh,
    signal
  );
  // Below the poll's least TDH on its snapshot day, the chain refuses the
  // ballot (POLL_NOT_ELIGIBLE) in a block.
  if (through.tdh !== null && through.tdh < minTdh) {
    refuse("You can't answer this poll.");
  }
  const prior = await wavesGateway.findPollBallot(
    poll.pollId,
    through.cid,
    signal
  );
  // The chain refuses a ballot that changes nothing (NO_CHANGE), in a block.
  if (prior && prior.version !== 0 && prior.selection === selection) {
    refuse("That's already your answer in this poll.");
  }
  const signing = await sessionOrWalletSigning(
    config,
    wallet,
    voter.principalId,
    OP_POLL_BALLOT_SET
  );
  await run(
    (actor) =>
      pollBallotSet(voter.principalId, actor, {
        pollId: poll.pollId,
        selection,
        priorVersion: prior?.version ?? 0,
        wallet: through.wallet,
      }),
    signing,
    signal,
    input.onWalletFee
  );
}

/** Sets the identity's wave REP for a wave and category to `value`. */
async function writeChainWaveRatingOnce(
  again: boolean,
  config: Config,
  wallet: Hex,
  input: {
    readonly waveId: string;
    readonly category: string;
    readonly value: bigint;
  } & OnWalletFee,
  signal?: AbortSignal
): Promise<void> {
  await assertGatewayReady(signal, { signed: again });
  const rater = await identityOfWallet(wallet, signal);
  const wave = await resolveWave(input.waveId, signal);
  // The chain refuses a wave's controller rating it (SELF_RATING) only in a
  // block, after taking the fee.
  if (lower(wave.controller) === lower(rater.principalId)) {
    refuse("You can't rate your own wave.");
  }
  const categoryId = waveRatingCategoryId(input.category);
  const rows = await wavesGateway.getWaveRatingsByRater(
    rater.principalId,
    signal
  );
  const prior = rows.find(
    (row) =>
      lower(row.target) === lower(wave.waveId) &&
      lower(row.category.id) === categoryId
  );
  const signing = await sessionOrWalletSigning(
    config,
    wallet,
    rater.principalId,
    OP_RATING_SET
  );
  await run(
    (actor) =>
      waveRatingSet(rater.principalId, actor, {
        waveId: wave.waveId,
        category: input.category,
        value: input.value,
        priorVersion: prior?.updatedHeight ?? 0,
      }),
    signing,
    signal,
    input.onWalletFee
  );
}

/*
 * Each writer reads what it changes (the vote, the ballot or the rating it
 * replaces) before it signs. When the chain refuses the nonce this browser
 * asked for because another device or tab went first, the whole write runs
 * once more: it reads again, then drafts and signs.
 */

/**
 * A writer's arguments after `again`, which is true on the second run: a
 * hold then says nothing was sent, since the first run's draft was signed.
 */
type AfterAgain<F> = F extends (again: boolean, ...rest: infer R) => unknown
  ? R
  : never;

/** `writeChainVoteOnce`, run once more after a nonce another write took. */
export function writeChainVote(
  ...args: AfterAgain<typeof writeChainVoteOnce>
): Promise<ChainVoteResult> {
  return withNonceRedraft((again) => writeChainVoteOnce(again, ...args));
}

/** `writeChainPollBallotOnce`, run again after a nonce another write took. */
export function writeChainPollBallot(
  ...args: AfterAgain<typeof writeChainPollBallotOnce>
): Promise<void> {
  return withNonceRedraft((again) => writeChainPollBallotOnce(again, ...args));
}

/** `writeChainWaveRatingOnce`, run again after a nonce another write took. */
export function writeChainWaveRating(
  ...args: AfterAgain<typeof writeChainWaveRatingOnce>
): Promise<void> {
  return withNonceRedraft((again) => writeChainWaveRatingOnce(again, ...args));
}
