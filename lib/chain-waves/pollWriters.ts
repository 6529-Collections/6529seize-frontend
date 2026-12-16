import type { Hex } from "viem";
import type { Config } from "wagmi";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { freshDocNonce, storeDoc } from "./docs";
import { sendWalletWrite, type ChainEntryStage } from "./entryWriters";
import { wavesGateway } from "./gateway";
import { resolveWave } from "./ids";
import {
  createdPollId,
  MAX_OPEN_POLLS,
  MAX_POLL_DOCUMENT_BYTES,
  MAX_POLL_DURATION_MS,
  MAX_POLL_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MIN_POLL_OPTIONS,
  POLL_MIN_TDH,
  pollCreate,
  pollDocument,
  pollMaxChoices,
} from "./pollOps";
import {
  assertGatewayReady,
  identityOfWallet,
  walletSigning,
  type ChainSigning,
} from "./signing";

/**
 * Making a poll on the 6529 Network: POLL_CREATE, signed by the connected
 * wallet of a wave manager. It checks what the chain would refuse before
 * anything is signed, since a refusal in a block still takes its fee. It
 * keeps the poll document in the gateway's document store before the
 * wallet signs, and returns once a block holds the poll; its block is then
 * followed until final (inBlockWatch.ts). The composer then posts the chat
 * message naming the poll and its document (useChainPollSender).
 */

/** The earliest a poll can close, from now. */
export const MIN_POLL_OPEN_MS = 10 * 60 * 1000;

/**
 * What the poll button says in 6529 Desktop, whose wallet can't sign a
 * poll yet.
 */
export const CHAIN_POLL_NOT_IN_DESKTOP =
  "Making a poll doesn't work in 6529 Desktop yet. Open this wave on 6529.io in your web browser to do it.";
const IN_DESKTOP =
  "Making a poll doesn't work in 6529 Desktop yet. Nothing was signed. Open this wave on 6529.io in your web browser to do it.";
const CHOICE_COUNT = `A poll needs ${MIN_POLL_OPTIONS} to ${MAX_POLL_OPTIONS} choices.`;
const LONG_CHOICE = `Each choice can be at most ${MAX_POLL_OPTION_LENGTH} characters.`;
const REPEATED_CHOICE = "Each choice must be different.";
const CLOSES_TOO_SOON = "A poll has to stay open for at least 10 minutes.";
const CLOSES_TOO_LATE = "A poll can stay open for at most 30 days.";
const WAVE_CLOSED = "This wave is closed, so it can't take new polls.";
const NOT_MANAGER = "Only the wave's creator and admins can make polls here.";
const TOO_MANY_OPEN = `This wave already has ${MAX_OPEN_POLLS} open polls. Wait for one to close.`;
const TDH_NOT_ON_CHAIN =
  "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later.";
const TDH_UPDATE_DUE =
  "The 6529 Network's daily TDH update is due at 00:00 UTC, which leaves too little time for a poll sent now. Try again after the update. Nothing was signed.";
const TOO_LONG =
  "This poll is too long to store. Shorten the message or the choices. Nothing was signed.";
const LATE_DRAFT =
  "The 6529 Network gateway drafted this poll to expire later than the page asked. Nothing was signed. Try again.";

/**
 * The gateway drafts a write to expire an hour after its own time when it
 * is given no expiresAt (chain-api `VALID_MS`).
 */
const DRAFT_VALID_MS = 3_600_000;

/** TDH days are UTC days, numbered from 1 January 1970. */
const DAY_MS = 86_400_000;

/**
 * How long before the next TDH day can apply a poll is no longer sent:
 * the draft expires then (pollExpiresAt), and the wallet prompt and the
 * block take a while.
 */
const TDH_UPDATE_MARGIN_MS = 5 * 60_000;

/**
 * When the TDH day after `dayInForce` can apply: the start of its UTC day.
 * Day N + 1 can apply in any block from then (TDH_DAILY_APPLY, with
 * tdhApplyFromMs 0 since rule version 5), and day N stays in force until
 * it does, which can be later.
 */
const nextTdhDayFrom = (dayInForce: number): number =>
  (dayInForce + 1) * DAY_MS;

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

/**
 * Refuses a poll when the next TDH day could apply before a block takes
 * it. A poll names the day in force, and a block that runs it under the
 * next day refuses it (STALE_VERSION) and still takes its fee.
 * - From the start of the next day's UTC day, that day can apply in any
 *   block.
 * - In the 5 minutes before, the draft, which expires then (pollExpiresAt),
 *   leaves too little time for the wallet and a block.
 */
const checkTdhDay = (dayInForce: number, nowMs: number): void => {
  const nextDayFrom = nextTdhDayFrom(dayInForce);
  if (nowMs >= nextDayFrom) {
    refuse(TDH_NOT_ON_CHAIN);
  }
  if (nowMs >= nextDayFrom - TDH_UPDATE_MARGIN_MS) {
    refuse(TDH_UPDATE_DUE);
  }
};

/**
 * A poll sent and signed that no block held in time. It may still land,
 * and its id is already known, so its message can name it.
 */
export class ChainPollPendingError extends ChainOperationError {
  constructor(readonly receipt: ChainPollReceipt) {
    super(
      "timeout",
      "Your poll was sent to the 6529 Network but isn't in a block yet."
    );
    this.name = "ChainPollPendingError";
  }
}

/** What the chain would refuse in trimmed choices: 2 to 32, different. */
function choicesRefusal(trimmed: readonly string[]): string | null {
  if (
    trimmed.length < MIN_POLL_OPTIONS ||
    trimmed.length > MAX_POLL_OPTIONS ||
    trimmed.some((option) => option === "")
  ) {
    return CHOICE_COUNT;
  }
  if (trimmed.some((option) => option.length > MAX_POLL_OPTION_LENGTH)) {
    return LONG_CHOICE;
  }
  if (new Set(trimmed).size !== trimmed.length) {
    return REPEATED_CHOICE;
  }
  return null;
}

/** The choices as the document keeps them: trimmed, 2 to 32, different. */
function checkedPollOptions(options: readonly string[]): string[] {
  const trimmed = options.map((option) => option.trim());
  const refusal = choicesRefusal(trimmed);
  if (refusal !== null) {
    refuse(refusal);
  }
  return trimmed;
}

/** A close time the chain wouldn't take, or that ends too soon. */
function closeTimeRefusal(closeTime: number, nowMs: number): string | null {
  if (
    !Number.isSafeInteger(closeTime) ||
    closeTime < nowMs + MIN_POLL_OPEN_MS
  ) {
    return CLOSES_TOO_SOON;
  }
  if (closeTime > nowMs + MAX_POLL_DURATION_MS) {
    return CLOSES_TOO_LATE;
  }
  return null;
}

/** Refuses a close time the chain wouldn't take, or that ends too soon. */
export function checkPollCloseTime(closeTime: number, nowMs: number): void {
  const refusal = closeTimeRefusal(closeTime, nowMs);
  if (refusal !== null) {
    refuse(refusal);
  }
}

/**
 * What writeChainPollCreate refuses before it reads anything: 6529
 * Desktop, the choices, the close time. The composer asks before it
 * uploads the message's media, so a poll the writer would refuse costs
 * no upload. Null when the writer would go on.
 */
export function chainPollDraftRefusal(
  draft: {
    readonly inDesktop: boolean;
    readonly options: readonly string[];
    readonly closeTime: number;
  },
  nowMs: number
): string | null {
  if (draft.inDesktop) {
    return IN_DESKTOP;
  }
  return (
    choicesRefusal(draft.options.map((option) => option.trim())) ??
    closeTimeRefusal(draft.closeTime, nowMs)
  );
}

/**
 * The draft's expiresAt: whichever comes first of the gateway's usual
 * hour, the close time and the start of the next TDH day's UTC day.
 * - A block takes a draft only before it expires, and the next TDH day
 *   applies only in a block from the start of its UTC day. So the poll
 *   never runs under a day it doesn't name.
 * - The chain takes a poll only when it closes at or after its draft's
 *   expiry, and at most 30 days after it. checkPollCloseTime has kept the
 *   close time within 30 days of now, and checkTdhDay the next day's start
 *   more than 5 minutes ahead, so both hold.
 */
export const pollExpiresAt = (
  closeTime: number,
  nowMs: number,
  snapshotDay: number
): number =>
  Math.min(closeTime, nowMs + DRAFT_VALID_MS, nextTdhDayFrom(snapshotDay));

/**
 * The wallet's signing, refusing a draft that expires after `latestMs`
 * before the wallet is asked.
 */
const expiringBy = (signing: ChainSigning, latestMs: number): ChainSigning => ({
  ...signing,
  signer: {
    ...signing.signer,
    sign: async (draft) => {
      const expiresAt = draftExpiresAt(draft);
      if (expiresAt === null || expiresAt > latestMs) {
        refuse(LATE_DRAFT);
      }
      return signing.signer.sign(draft);
    },
  },
});

interface ChainPollCreateInput {
  /** The wave's chain id, or its 6529.io id when it was imported. */
  readonly waveId: string;
  /** 6529.io's id for the wave, which the pages hold the write under. */
  readonly scope: string;
  /** The message's text: the poll's question. */
  readonly question: string;
  readonly options: readonly string[];
  readonly multichoice: boolean;
  /** Whether 6529.io hides who answered; the chain's ballots are public. */
  readonly anonymous: boolean;
  /** Only those who can post in the wave, and its managers, answer. */
  readonly onlyPosters: boolean;
  /** ms */
  readonly closeTime: number;
  /** The wallet signs through 6529 Desktop's browser forwarding. */
  readonly inDesktop?: boolean | undefined;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
}

/** A poll a block holds (or one sent that may still land). */
export interface ChainPollReceipt {
  readonly pollId: Hex;
  readonly txId: Hex;
  /** Where the gateway's document store keeps the question and choices. */
  readonly documentCid: Hex;
}

/**
 * Makes a poll in a wave on the 6529 Network as the connected wallet's
 * identity. Before the wallet prompt it reads the wave, the identity's
 * rights there, the wave's open polls and the TDH day in force, at the
 * head, and refuses what POLL_CREATE's checks would: a wave not OPEN, a
 * signer who doesn't manage it, 16 open polls, choices or a close time
 * outside the chain's bounds, or a TDH day about to change or already
 * past its UTC day (checkTdhDay). The draft expires within the hour, or at
 * the close time or the end of the poll's TDH day when either is sooner
 * (pollExpiresAt), and a later drafted expiry is refused before the wallet
 * signs. In 6529 Desktop, whose wallet forwarding doesn't list the
 * operation yet, it stops before anything is read or signed. Throws
 * ChainPollPendingError for a poll signed and sent that no block held in
 * time.
 */
export async function writeChainPollCreate(
  config: Config,
  wallet: Hex,
  input: ChainPollCreateInput,
  signal?: AbortSignal
): Promise<ChainPollReceipt> {
  input.onStage?.("preparing");
  if (input.inDesktop === true) {
    refuse(IN_DESKTOP);
  }
  const options = checkedPollOptions(input.options);
  checkPollCloseTime(input.closeTime, Date.now());
  // Before any read, and before the poll document is stored.
  await assertGatewayReady(signal);
  const author = await identityOfWallet(wallet, signal);
  const wave = await resolveWave(input.waveId, signal);
  if (wave.status !== "open") {
    refuse(WAVE_CLOSED);
  }
  const rights = await wavesGateway.getWaveRights(
    wave.waveId,
    author.principalId,
    signal
  );
  if (rights?.isManager !== true) {
    refuse(NOT_MANAGER);
  }
  // The wave's count of open polls, which the chain checks; a gateway
  // that doesn't give it has the wave's polls counted.
  const open =
    wave.openPolls ??
    (await wavesGateway.countOpenWavePolls(
      wave.waveId,
      MAX_OPEN_POLLS,
      signal
    ));
  if (open === null) {
    throw new ChainOperationError(
      "rejected",
      "POLL_COUNT_UNVERIFIED",
      "POLL_COUNT_UNVERIFIED"
    );
  }
  if (open >= MAX_OPEN_POLLS) {
    refuse(TOO_MANY_OPEN);
  }
  // The day the chain has applied, never the page's clock: the chain can
  // apply a day later than the start of its UTC day.
  const snapshotDay = await wavesGateway.getTdhDay(signal);
  if (snapshotDay === null || snapshotDay < 1) {
    return refuse(TDH_NOT_ON_CHAIN);
  }
  checkTdhDay(snapshotDay, Date.now());
  const document = pollDocument({
    nonceWord: freshDocNonce(),
    waveId: wave.waveId,
    author: author.principalId,
    question: input.question,
    options,
    multichoice: input.multichoice,
    anonymous: input.anonymous,
    createdAt: Date.now(),
  });
  if (document.bytes.length > MAX_POLL_DOCUMENT_BYTES) {
    refuse(TOO_LONG);
  }
  await storeDoc(document.bytes, signal);
  // The reads and the store take time: the close time and the TDH day are
  // checked again.
  const now = Date.now();
  checkPollCloseTime(input.closeTime, now);
  checkTdhDay(snapshotDay, now);
  const expiresAt = pollExpiresAt(input.closeTime, now, snapshotDay);
  const receiptOf = (txId: Hex): ChainPollReceipt => ({
    pollId: createdPollId(txId),
    txId,
    documentCid: document.cid,
  });
  const sent = await sendWalletWrite(
    (actor) => {
      const operation = pollCreate(author.principalId, actor, {
        waveId: wave.waveId,
        optionsHash: document.optionsHash,
        optionCount: options.length,
        maxChoices: pollMaxChoices(options.length, input.multichoice),
        closeTime: input.closeTime,
        minTdh: POLL_MIN_TDH,
        onlyPosters: input.onlyPosters,
        snapshotDay,
      });
      return { ...operation, request: { ...operation.request, expiresAt } };
    },
    expiringBy(walletSigning(config, wallet), expiresAt),
    {
      pending: (txId) => new ChainPollPendingError(receiptOf(txId)),
      onStage: input.onStage,
      signal,
      about: { scope: input.scope },
    }
  );
  return receiptOf(sent.txId);
}
