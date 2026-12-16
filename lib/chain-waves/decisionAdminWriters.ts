import type { Hex } from "viem";
import type { Config } from "wagmi";
import { formatDate } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { desktopWalletSignsNetwork } from "@/services/desktop/desktopBrowserWallet";
import { decisionArchive, wavePauseRemove, wavePauseSet } from "./decisionOps";
import {
  isCountedDecision,
  PAUSE_LEAD_MS,
  pauseBlocked,
  pauseToResume,
  pauseWaitsFor,
  resumeExpiresAt,
  resumeWaitsFor,
} from "./decisionPauses";
import { getCheckedDecision } from "./entryGateway";
import { sendWalletWrite, type ChainEntryStage } from "./entryWriters";
import { wavesGateway, type ChainDecision, type ChainWave } from "./gateway";
import {
  assertGatewayReady,
  identityOfWallet,
  walletSigning,
  type ChainSigning,
} from "./signing";

/**
 * Pausing, resuming and archiving a decision on the 6529 Network:
 * WAVE_PAUSE_SET, WAVE_PAUSE_REMOVE and DECISION_ARCHIVE (P61 1.16). Each is
 * signed by the connected wallet of a wave manager, and an archive of a
 * decision that isn't a DRAFT by the wave's controller's. Each checks what
 * the chain would refuse before anything is signed, since a refusal in a
 * block still takes its fee, and returns once a block holds it; its block
 * is then followed until final (inBlockWatch.ts). In 6529 Desktop the
 * wallet signs through browser forwarding, as for the other 6529 Network
 * changes the website's table lists; a 6529 Desktop that doesn't sign them
 * refuses the request before anything is signed
 * (walletForwardingPrecheck.ts), and the refusal says so (DESKTOP_REFUSED).
 */

export { PAUSE_LEAD_MS } from "./decisionPauses";

const NOT_MANAGER =
  "Only a wave manager can pause, resume or archive a decision here.";
const NOT_CONTROLLER =
  "Only the wave's controller can archive a decision that has been published. A wave manager can archive a draft.";
const NO_WAVE = "This wave isn't on the 6529 Network.";
const COUNTING =
  "This decision is counting its result. Try again in a few minutes.";
const NOT_PAUSABLE =
  "Only a published rank decision with result times can be paused.";
const ALREADY_PAUSED =
  "This decision already has a pause that lasts until it's resumed.";
const PAUSE_LIMIT =
  "This decision has as many pauses as the 6529 Network allows.";
const NOT_PAUSED = "This decision's results aren't paused.";
const ARCHIVED = "This decision is already archived.";
const DESIGNATED =
  "This decision is the wave's designated decision, so it can't be archived.";
const LATE_DRAFT =
  "The 6529 Network gateway drafted this pause to expire at another time than when it starts. Nothing was signed. Try again.";
const LATE_RESUME =
  "The 6529 Network gateway drafted this resume to expire after the decision's next result time. Nothing was signed. Try again.";
const pauseResultSoon = (time: string) =>
  `This decision counts its next result at ${time}, and a pause sent now starts too late to stop it. Nothing was signed. Pause results after that result is counted.`;
const resumeResultSoon = (time: string) =>
  `This decision counts its next result at ${time}, too soon for a resume to reach a block before it. Nothing was signed. Resume results after that result is counted.`;
const PAUSE_PENDING =
  "Your pause was sent to the 6529 Network but isn't in a block yet. If no block takes it before it starts, it doesn't happen. Check again in a few minutes.";
const RESUME_PENDING =
  "Your resume was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes.";
const ARCHIVE_PENDING =
  "Your archive was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you try again.";
const CHANGED =
  "This decision changed on the 6529 Network since you opened it. Nothing was signed. Check it and try again.";
const DESKTOP_REFUSED =
  "This version of 6529 Desktop can't sign this request. Nothing was signed. Update 6529 Desktop, or open this decision on 6529.io in your web browser.";

/**
 * EIP-1193 4200: the wallet won't take this request. 6529 Desktop's
 * forwarding throws it, with nothing signed, when it refuses a 6529 Network
 * change in the app because this 6529 Desktop didn't report this website's
 * table of them (walletForwardingPrecheck.ts).
 */
const UNSUPPORTED_REQUEST = 4200;
/** How deep a wallet error's causes are read for that code. */
const MAX_CAUSE_DEPTH = 5;

const isUnsupportedRequest = (error: unknown): boolean => {
  let current: unknown = error;
  for (
    let depth = 0;
    depth < MAX_CAUSE_DEPTH && typeof current === "object" && current !== null;
    depth += 1
  ) {
    const { code, cause } = current as { code?: unknown; cause?: unknown };
    if (code === UNSUPPORTED_REQUEST || code === String(UNSUPPORTED_REQUEST)) {
      return true;
    }
    current = cause;
  }
  return false;
};

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

const same = (a: Hex, b: Hex): boolean => a.toLowerCase() === b.toLowerCase();

/** A result time as the refusals name it: the hour and minute. */
const timeOf = (input: ChainDecisionAdminInput, ms: number): string =>
  formatDate(input.locale ?? DEFAULT_LOCALE, ms, { timeStyle: "short" });

interface ChainDecisionAdminInput {
  /** The decision's chain id, or its 6529.io id when it was imported. */
  readonly decisionId: string;
  /** 6529.io's id for the wave, which the pages hold the write under. */
  readonly scope: string;
  /**
   * The wallet signs through 6529 Desktop's browser forwarding: a request
   * that this 6529 Desktop doesn't sign is refused in DESKTOP_REFUSED's
   * words.
   */
  readonly inDesktop?: boolean | undefined;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  /** Once the wallet has signed: the write's id and its expiry (ms). */
  readonly onSigned?:
    | ((txId: Hex, expiresAt: number | null) => void)
    | undefined;
  /** The locale a refusal names a time in. */
  readonly locale?: SupportedLocale | undefined;
  /** What the dialog showed when it was confirmed. */
  readonly shown?: ChainDecisionShown | undefined;
}

/**
 * What a confirmation dialog showed: for Resume the pause it removes, for
 * Archive the decision's status and settings version.
 */
interface ChainDecisionShown {
  readonly pauseId?: number | undefined;
  readonly pauseVersion?: number | undefined;
  readonly status?: ChainDecision["status"] | undefined;
  readonly configVersion?: number | undefined;
}

/**
 * Refuses, before anything is signed, when the head differs from what the
 * dialog showed in a field `head` gives and the dialog gave too. The fresh
 * read would otherwise sign against the head, so the chain's version check
 * can't catch a change made while the dialog was open.
 */
function refuseIfChanged(
  shown: ChainDecisionShown | undefined,
  head: ChainDecisionShown
): void {
  if (shown === undefined) {
    return;
  }
  const fields = Object.keys(head) as (keyof ChainDecisionShown)[];
  if (
    fields.some((key) => shown[key] !== undefined && shown[key] !== head[key])
  ) {
    refuse(CHANGED);
  }
}

/** A pause, resume or archive a block holds. */
interface ChainDecisionAdminReceipt {
  readonly decisionId: Hex;
  readonly txId: Hex;
}

/** A pause a block holds, and when it starts (ms). */
interface ChainPauseReceipt extends ChainDecisionAdminReceipt {
  readonly start: number;
}

interface ManagerContext {
  readonly principalId: Hex;
  readonly decision: ChainDecision;
  readonly wave: ChainWave;
}

/**
 * The signer's principal, the decision and its wave at the head; throws
 * unless the signer manages the wave as the chain reads it.
 */
async function managerContext(
  wallet: Hex,
  input: ChainDecisionAdminInput,
  signal: AbortSignal | undefined
): Promise<ManagerContext> {
  input.onStage?.("preparing");
  await assertGatewayReady(signal);
  const author = await identityOfWallet(wallet, signal);
  const decision = await getCheckedDecision(input.decisionId, signal);
  const wave = await wavesGateway.getWave(decision.waveId, signal);
  if (wave === null) {
    return refuse(NO_WAVE);
  }
  const rights = await wavesGateway.getWaveRights(
    wave.waveId,
    author.principalId,
    signal
  );
  if (rights?.isManager !== true) {
    refuse(NOT_MANAGER);
  }
  return { principalId: author.principalId, decision, wave };
}

const pausesOf = async (decisionId: Hex, signal: AbortSignal | undefined) =>
  (await wavesGateway.getDecisionPauses(decisionId, signal))?.pauses ?? [];

/**
 * The connected wallet's signing. In 6529 Desktop, a request its
 * forwarding refuses because this 6529 Desktop doesn't sign this website's
 * 6529 Network changes (an older one, or one with another table of them)
 * is refused in DESKTOP_REFUSED's words rather than as an unknown error.
 */
const managerSigning = (
  config: Config,
  wallet: Hex,
  input: ChainDecisionAdminInput
): ChainSigning => {
  const base = walletSigning(config, wallet);
  if (input.inDesktop !== true) {
    return base;
  }
  return {
    ...base,
    signer: {
      ...base.signer,
      sign: async (draft) => {
        try {
          return await base.signer.sign(draft);
        } catch (error) {
          if (isUnsupportedRequest(error) && !desktopWalletSignsNetwork()) {
            refuse(DESKTOP_REFUSED);
          }
          throw error;
        }
      },
    },
  };
};

/**
 * The wallet's signing, refusing before the wallet is asked a draft whose
 * expiry `fits` doesn't accept, in the words `late`.
 */
const expiringWhen = (
  signing: ChainSigning,
  fits: (expiresAt: number) => boolean,
  late: string
): ChainSigning => ({
  ...signing,
  signer: {
    ...signing.signer,
    sign: async (draft) => {
      const expiresAt = draftExpiresAt(draft);
      if (expiresAt === null || !fits(expiresAt)) {
        refuse(late);
      }
      return signing.signer.sign(draft);
    },
  },
});

/**
 * Adds a pause to a published decision's results, starting PAUSE_LEAD_MS
 * from now and lasting until it is resumed. Entries and voting go on.
 */
export async function pauseChainDecision(
  config: Config,
  wallet: Hex,
  input: ChainDecisionAdminInput,
  signal?: AbortSignal
): Promise<ChainPauseReceipt> {
  const { principalId, decision } = await managerContext(wallet, input, signal);
  if (decision.status !== "published" || !isCountedDecision(decision)) {
    refuse(NOT_PAUSABLE);
  }
  if (decision.due) {
    refuse(COUNTING);
  }
  const blocked = pauseBlocked(
    await pausesOf(decision.decisionId, signal),
    Date.now()
  );
  if (blocked === "open") {
    refuse(ALREADY_PAUSED);
  }
  if (blocked === "limit") {
    refuse(PAUSE_LIMIT);
  }
  const now = Date.now();
  const resultAt = pauseWaitsFor(decision, now);
  if (resultAt !== null) {
    refuse(pauseResultSoon(timeOf(input, resultAt)));
  }
  const start = now + PAUSE_LEAD_MS;
  const sent = await sendWalletWrite(
    (actor) =>
      wavePauseSet(principalId, actor, {
        decisionId: decision.decisionId,
        expectedConfigVersion: decision.configVersion,
        start,
      }),
    // Exactly at its start, as 6529 Desktop's host and browser page require
    // of a pause: no block can include it once it has started.
    expiringWhen(
      managerSigning(config, wallet, input),
      (expiresAt) => expiresAt === start,
      LATE_DRAFT
    ),
    {
      pending: () => new ChainOperationError("timeout", PAUSE_PENDING),
      onStage: input.onStage,
      onSigned: input.onSigned,
      signal,
      about: { scope: input.scope },
    }
  );
  return { decisionId: decision.decisionId, txId: sent.txId, start };
}

/**
 * Removes the pause that holds the decision's results (or the next one to
 * start): results count again from its block's time. For a published
 * decision the draft expires before its next result time, so it can't
 * land once the chain would refuse it. An ended or archived decision has
 * no result time to wait for. It refuses when that pause isn't the one the
 * dialog showed, at the same version.
 */
export async function resumeChainDecision(
  config: Config,
  wallet: Hex,
  input: ChainDecisionAdminInput,
  signal?: AbortSignal
): Promise<ChainDecisionAdminReceipt> {
  const { principalId, decision } = await managerContext(wallet, input, signal);
  if (decision.due) {
    refuse(COUNTING);
  }
  const pause = pauseToResume(
    await pausesOf(decision.decisionId, signal),
    Date.now()
  );
  if (pause === null) {
    return refuse(NOT_PAUSED);
  }
  refuseIfChanged(input.shown, {
    pauseId: pause.pauseId,
    pauseVersion: pause.version,
  });
  const now = Date.now();
  const resultAt = resumeWaitsFor(decision, now);
  if (resultAt !== null) {
    refuse(resumeResultSoon(timeOf(input, resultAt)));
  }
  const expiresAt = resumeExpiresAt(decision, now);
  const signing = managerSigning(config, wallet, input);
  const sent = await sendWalletWrite(
    (actor) =>
      wavePauseRemove(principalId, actor, {
        decisionId: decision.decisionId,
        pauseId: pause.pauseId,
        expectedPauseVersion: pause.version,
        expiresAt,
      }),
    expiresAt === null
      ? signing
      : expiringWhen(signing, (at) => at <= expiresAt, LATE_RESUME),
    {
      pending: () => new ChainOperationError("timeout", RESUME_PENDING),
      onStage: input.onStage,
      onSigned: input.onSigned,
      signal,
      about: { scope: input.scope },
    }
  );
  return { decisionId: decision.decisionId, txId: sent.txId };
}

// Publishing a draft can leave its settings version unchanged. The signed
// archive only binds the version, so check the status on both sides of the
// wallet prompt, before sendWalletWrite records or submits the signature.
function archiveSigning(
  signing: ChainSigning,
  confirmed: ChainDecision,
  signal: AbortSignal | undefined
): ChainSigning {
  const unchanged = async () => {
    const current = await getCheckedDecision(confirmed.decisionId, signal);
    signal?.throwIfAborted();
    return (
      current.status === confirmed.status &&
      current.configVersion === confirmed.configVersion &&
      (current.designation ?? 0) === 0
    );
  };
  return {
    ...signing,
    signer: {
      ...signing.signer,
      sign: async (draft) => {
        if (!(await unchanged())) refuse(CHANGED);
        const signature = await signing.signer.sign(draft);
        if (!(await unchanged().catch(() => false))) {
          refuse(
            "We couldn't confirm that the decision was still the same after you signed. Your archive was not sent. Review the decision and try again."
          );
        }
        return signature;
      },
    },
  };
}

/**
 * Archives the decision. A wave manager archives a DRAFT; only the wave's
 * controller one that is PUBLISHED or ENDED. The chain takes it at any
 * time: a result already due is still counted afterwards. It refuses when
 * the decision's status or settings version isn't what the dialog showed.
 */
export async function archiveChainDecision(
  config: Config,
  wallet: Hex,
  input: ChainDecisionAdminInput,
  signal?: AbortSignal
): Promise<ChainDecisionAdminReceipt> {
  const { principalId, decision, wave } = await managerContext(
    wallet,
    input,
    signal
  );
  if (decision.status === "archived") {
    refuse(ARCHIVED);
  }
  refuseIfChanged(input.shown, {
    status: decision.status,
    configVersion: decision.configVersion,
  });
  if (decision.status !== "draft" && !same(wave.controller, principalId)) {
    refuse(NOT_CONTROLLER);
  }
  if ((decision.designation ?? 0) !== 0) {
    refuse(DESIGNATED);
  }
  const sent = await sendWalletWrite(
    (actor) =>
      decisionArchive(principalId, actor, {
        decisionId: decision.decisionId,
        expectedConfigVersion: decision.configVersion,
      }),
    archiveSigning(managerSigning(config, wallet, input), decision, signal),
    {
      pending: () => new ChainOperationError("timeout", ARCHIVE_PENDING),
      onStage: input.onStage,
      onSigned: input.onSigned,
      signal,
      about: { scope: input.scope },
    }
  );
  return { decisionId: decision.decisionId, txId: sent.txId };
}
