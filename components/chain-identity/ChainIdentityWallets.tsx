"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { isAddress, type Hex } from "viem";
import type { Config } from "wagmi";
import { useAuth } from "@/components/auth/authContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  isSenior,
  joinStart,
  MAX_WAITING_PER_IDENTITY,
  MAX_WAITING_PER_WALLET,
  type JoinStart,
} from "@/lib/chain-identity/controlChanges";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { identityRemove } from "@/lib/chain-identity/identityOps";
import {
  draftJoin,
  JOIN_VALID_MS,
  joinReadiness,
  ROLE_SIGNER,
  type JoinReadiness,
} from "@/lib/chain-identity/joins";
import {
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import {
  serverStartedJoins,
  snapshotStartedJoins,
  startedJoins,
  subscribeStartedJoins,
} from "@/lib/chain-identity/pendingJoin";
import { chainRelay } from "@/lib/chain-identity/relay";
import { shortWallet, walletSigner } from "@/lib/chain-identity/signers";
import ChainActionStatus from "./ChainActionStatus";
import ChainStartedJoin, { type ControlReadStatus } from "./ChainStartedJoin";
import ChainWaitingChanges from "./ChainWaitingChanges";
import { chainErrorMessage } from "./chainErrorMessage";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainSection,
  shortHex,
} from "./chainIdentityUi";
import {
  type ChainActionState,
  shownBeforeHandOff,
  useChainAction,
} from "./useChainAction";
import { useChainClock } from "./useChainClock";
import { useChainSigner } from "./useChainSigner";
import { utcDayText, waitDaysText } from "./controlWords";

const sameWallet = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

/** The time the joining wallet has to sign, in hours, as words. */
const joinWindow = (locale: SupportedLocale): string =>
  new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "hour",
    unitDisplay: "long",
  }).format(JOIN_VALID_MS / 3_600_000);

/** What the chain says about the wallet typed under "Add a wallet". */
function addWalletHint(
  locale: SupportedLocale,
  input: {
    readonly typed: string;
    readonly typedOk: boolean;
    readonly readiness: JoinReadiness | null;
    readonly principalId: Hex;
    readonly checking: boolean;
    readonly error: unknown;
  }
): string | null {
  const { readiness } = input;
  if (input.typed !== "" && !input.typedOk) {
    return t(locale, "chainIdentity.wallets.addInvalid");
  }
  if (input.typedOk && input.checking && readiness === null) {
    return t(locale, "chainIdentity.wallets.checking");
  }
  if (readiness?.kind === "bound") {
    return sameWallet(readiness.principalId, input.principalId)
      ? t(locale, "chainIdentity.wallets.readyMine")
      : t(locale, "chainIdentity.wallets.readyBound");
  }
  if (readiness?.kind === "waiting") {
    return t(locale, "chainIdentity.wallets.readyWaiting", {
      left: formatUtcDateTime(locale, readiness.leftMs),
      until: formatUtcDateTime(locale, readiness.untilMs),
    });
  }
  if (readiness?.kind === "free") {
    return t(locale, "chainIdentity.wallets.readyFree");
  }
  return input.error === null ? null : chainErrorMessage(locale, input.error);
}

/** Why this wallet can't start a join now, or null when it can. */
function joinBlockedText(
  locale: SupportedLocale,
  start: JoinStart | null,
  noLongStanding: boolean
): string | null {
  if (start === null) {
    return null;
  }
  switch (start.kind) {
    case "tooNew":
      return t(
        locale,
        noLongStanding
          ? "chainIdentity.wallets.noneLongStanding"
          : "chainIdentity.wallets.tooNew"
      );
    case "walletLimit":
      return t(locale, "chainIdentity.wallets.walletLimit", {
        count: MAX_WAITING_PER_WALLET,
      });
    case "identityLimit":
      return t(locale, "chainIdentity.wallets.identityLimit", {
        count: MAX_WAITING_PER_IDENTITY,
      });
    case "open":
    case "atOnce":
    case "waits":
      return null;
  }
}

/**
 * What leaving does, said before the wallet signs, as short paragraphs:
 * what it does to signing rules that name the wallet first, then to the
 * wallet, then what comes after.
 */
function leaveNote(
  locale: SupportedLocale,
  input: {
    readonly rejoinWaitMs: number | null;
    readonly nowMs: number;
    /** What it does to signing rules that name it; null: nothing. */
    readonly rules: string | null;
  }
): readonly string[] {
  const effect =
    input.rejoinWaitMs === null
      ? t(locale, "chainIdentity.wallets.leaveNoteNoWait")
      : t(locale, "chainIdentity.wallets.leaveNote", {
          date: formatUtcDateTime(locale, input.nowMs + input.rejoinWaitMs),
        });
  return [
    input.rules,
    effect,
    t(locale, "chainIdentity.wallets.leaveAfter"),
  ].filter((part) => part !== null);
}

/**
 * The identity's policy as a page read it, for Add a wallet and Leave this
 * identity under a policy in force: still being read, not read, or read.
 */
export type PolicyGate =
  | { readonly status: "reading" | "error" }
  | {
      readonly status: "read";
      /** Whether the policy route gives a policy in force. */
      readonly inForce: boolean;
      /** Bound members that meet the policy rule alone. */
      readonly joinsAlone: readonly string[];
      /** The members the policy in force names, and whether each is bound. */
      readonly members: readonly {
        readonly address: string;
        readonly bound: boolean;
      }[];
      /** The members a waiting change to the policy names. */
      readonly waitingNames: readonly string[];
    };

/**
 * Whether a policy is in force, from one read: the page's policy read when
 * it gives one, else this section's control read. Until that read is in,
 * or when it failed, nothing is known, and nothing that depends on it is
 * offered or said.
 */
type RulesInForce = "inForce" | "none" | "reading" | "error";

function rulesInForceOf(
  policyRead: PolicyGate | undefined,
  control: {
    readonly data: { readonly policyInForce: boolean } | null | undefined;
    readonly isError: boolean;
  }
): RulesInForce {
  if (policyRead !== undefined) {
    if (policyRead.status !== "read") return policyRead.status;
    return policyRead.inForce ? "inForce" : "none";
  }
  const state = controlReadState(control);
  if (state === "failed") return "error";
  if (state === "reading" || !control.data) return "reading";
  return control.data.policyInForce ? "inForce" : "none";
}

/**
 * Where a read stands: in, still out, or failed. A read that found
 * nothing counts as failed, and so does a later read that failed while an
 * earlier one stays on screen: nothing starts from a read that may be out
 * of date.
 */
type ReadState = "in" | "reading" | "failed";

function controlReadState(control: {
  readonly data: unknown;
  readonly isError: boolean;
}): ReadState {
  if (control.isError || control.data === null) return "failed";
  return control.data === undefined ? "reading" : "in";
}

function policyReadState(policy: PolicyGate | undefined): ReadState {
  if (policy === undefined || policy.status === "read") return "in";
  return policy.status === "error" ? "failed" : "reading";
}

/** The two reads Add a wallet needs, as one: the worse of the two. */
/**
 * A confirm shows its fee and Sign only while the reads it rests on are in.
 * The withdraw effects reset the action too, but only after a paint.
 */
function confirmWhileRead(
  state: ChainActionState,
  reads: ReadState
): ChainActionState {
  return state.kind === "confirm" && reads !== "in" ? { kind: "idle" } : state;
}

/** A started join's row, from where the control read stands. */
const CONTROL_STATUS: Readonly<Record<ReadState, ControlReadStatus>> = {
  in: "ready",
  reading: "loading",
  failed: "failed",
};

function bothReads(first: ReadState, second: ReadState): ReadState {
  if (first === "failed" || second === "failed") return "failed";
  return first === "reading" || second === "reading" ? "reading" : "in";
}

type PolicyJoin = "none" | "reading" | "error" | "alone" | "needsOthers";

/** Under a policy in force, whether this section can offer `wallet` a join. */
function policyJoinOf(
  rules: RulesInForce,
  policy: PolicyGate | undefined,
  wallet: string
): PolicyJoin {
  if (rules !== "inForce") return rules;
  if (policy?.status !== "read") return "needsOthers";
  return policy.joinsAlone.some((item) => sameWallet(item, wallet))
    ? "alone"
    : "needsOthers";
}

/** Add a wallet's text; none while no join can be offered. */
function addBodyKeyOf(policyJoin: PolicyJoin) {
  if (policyJoin === "alone") {
    return "chainIdentity.wallets.addBodyUnderRules" as const;
  }
  if (policyJoin === "none") return "chainIdentity.wallets.addBody" as const;
  return null;
}

/** What Add a wallet says in place of its form under a policy, if anything. */
function joinRulesHint(
  locale: SupportedLocale,
  policyJoin: PolicyJoin
): string | null {
  return policyJoin === "needsOthers"
    ? t(locale, "chainIdentity.wallets.addNeedsRules")
    : null;
}

/**
 * Add a wallet's one line while its reads aren't in: checking while they
 * load; once one failed, that adding waits, unless the line under the
 * wallets already says so for leaving too.
 */
function addReadsLine(
  locale: SupportedLocale,
  reads: ReadState,
  saidWithLeave: boolean
): string | null {
  if (reads === "reading") {
    return t(locale, "chainIdentity.wallets.addChecking");
  }
  if (reads === "failed" && !saidWithLeave) {
    return t(locale, "chainIdentity.wallets.unreadAdd");
  }
  return null;
}

type PolicyLeave =
  | "none"
  | "reading"
  | "error"
  | "unnamed"
  | "alone"
  | "needsOthers";

/**
 * Under a policy in force, whether `wallet` can leave by signing alone. The
 * chain takes a wallet's leaving as a change to the rules when the policy in
 * force or its waiting change names it, and then checks it against the
 * policy in force: a member leaves where its signature alone meets that
 * policy's rule, waiting change or not, and a wallet only the waiting change
 * names is no member yet, so it can't. A wallet neither names still leaves
 * alone (chain-tx envelope.rs, `self_removal_governed`).
 */
function policyLeaveOf(
  rules: RulesInForce,
  policy: PolicyGate | undefined,
  wallet: string
): PolicyLeave {
  if (rules !== "inForce") return rules;
  if (policy?.status !== "read") return "needsOthers";
  const names = (list: readonly string[]) =>
    list.some((item) => sameWallet(item, wallet));
  if (names(policy.members.map((member) => member.address))) {
    return names(policy.joinsAlone) ? "alone" : "needsOthers";
  }
  return names(policy.waitingNames) ? "needsOthers" : "unnamed";
}

const LEAVE_OFFERED: ReadonlySet<PolicyLeave> = new Set([
  "none",
  "unnamed",
  "alone",
]);

/** The line under the wallets about leaving, if any. */
function leaveHintOf(
  locale: SupportedLocale,
  policyLeave: PolicyLeave
): string | null {
  switch (policyLeave) {
    case "none":
      return t(locale, "chainIdentity.wallets.leaveHint");
    case "unnamed":
    case "alone":
      return t(locale, "chainIdentity.wallets.leaveHintUnderRules");
    case "needsOthers":
      return t(locale, "chainIdentity.wallets.leaveNeedsRules");
    case "error":
      // The read that decides leaving failed: one line for both actions.
      return t(locale, "chainIdentity.wallets.unreadLeave");
    case "reading":
      return null;
  }
}

/**
 * What leaving does to signing rules that name this wallet: the chain makes
 * each rule need every member still bound, and drops a waiting weakening or
 * recovery; with no member left bound, the rules end (chain-exec bindings,
 * CHAIN-SPEC 1.9's unbinding rule).
 */
function leaveRulesNote(
  locale: SupportedLocale,
  policyLeave: PolicyLeave,
  policy: PolicyGate | undefined,
  wallet: string
): string | null {
  if (policyLeave !== "alone" || policy?.status !== "read") return null;
  const stays = policy.members.some(
    (member) => member.bound && !sameWallet(member.address, wallet)
  );
  return t(
    locale,
    stays
      ? "chainIdentity.wallets.leaveRulesChange"
      : "chainIdentity.wallets.leaveRulesEnd"
  );
}

/**
 * The section's line on who signs. Under a policy in force, its rules say
 * which wallets sign and which approve a new one; with none, where the
 * wallets' standing decides, each wallet signs on its own but only
 * long-standing wallets change the wallets, and with no control rule any
 * wallet signs. Until the reads say which, it says only what always holds.
 */
function bodyKeyOf(
  rules: RulesInForce,
  control:
    | { readonly decides: boolean; readonly controlRule: boolean }
    | null
    | undefined
) {
  if (rules === "inForce") {
    return "chainIdentity.wallets.bodyUnderRules" as const;
  }
  if (rules === "none" && control?.decides === true) {
    return "chainIdentity.wallets.bodyControl" as const;
  }
  if (rules === "none" && control?.controlRule === false) {
    return "chainIdentity.wallets.body" as const;
  }
  return "chainIdentity.wallets.bodyUnread" as const;
}

/**
 * The identity's wallets: IDENTITY_REMOVE for this wallet itself, unless it
 * is the last (the 6529 Network takes a removal only from the wallet being
 * removed), and IDENTITY_JOIN, which this wallet signs first and 6529.io's
 * relay holds until the new wallet signs, on this device or another.
 */
export default function ChainIdentityWallets({
  wallet,
  config,
  identity,
  rejoinWaitMs,
  onChanged,
  onIncluded,
  compact,
  policyRead,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly identity: ChainIdentity;
  /**
   * The chain's wait before a wallet that left can join another identity or
   * create one; null: unknown.
   */
  readonly rejoinWaitMs: number | null;
  readonly onChanged: () => void;
  /**
   * Hears a leave once a block holds it: this section goes as soon as the
   * identity reads without this wallet, so the page shows where it stands.
   */
  readonly onIncluded?: ((txId: Hex, final: boolean) => void) | undefined;
  /**
   * For a page that lists the identity's wallets itself, with their
   * details: this section takes that page's heading, names each wallet by
   * its short address, and tags only the wallets that page doesn't list,
   * since it tags the ones it lists on their own rows. Off by default.
   */
  readonly compact?:
    | {
        readonly heading: string;
        readonly listedElsewhere: readonly string[];
      }
    | undefined;
  /**
   * The identity's policy, for Add a wallet and Leave under a policy in
   * force. A change the rules govern needs their signers, and this section
   * collects one wallet's signature, so under a policy it offers a join or
   * a leave only where this wallet's signature alone does; not given, it
   * offers neither under a policy.
   */
  readonly policyRead?: PolicyGate | undefined;
}) {
  const locale = useBrowserLocale();
  const { requestAuth } = useAuth();
  const signer = useChainSigner();
  const [joining, setJoining] = useState("");
  // The wallet the join being signed adds: fixed when "Add wallet" is clicked.
  const [joinTarget, setJoinTarget] = useState<Hex | null>(null);
  // Once a block holds a leave, this section goes as soon as the identity
  // reads without the wallet, and the page shows where the leave stands.
  const [leaveHandedOff, setLeaveHandedOff] = useState(false);
  const leave = useChainAction(
    (draft, final) => {
      if (onIncluded) {
        setLeaveHandedOff(true);
        onIncluded(draft.txId, final);
      }
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  // The join's first signature is held for the new wallet: nothing is sent.
  const join = useChainAction(() => setJoining(""));
  const started = useSyncExternalStore(
    subscribeStartedJoins,
    snapshotStartedJoins,
    serverStartedJoins
  ).filter((item) => sameWallet(item.principalId, identity.principalId));
  const nowMs = useChainClock();
  // One held join per wallet: its nonce would clash with a second one's.
  const waiting = started.find(
    (item) =>
      sameWallet(item.identityWallet, wallet) && item.expiresAtMs > nowMs
  );

  const typed = joining.trim();
  const typedOk = isAddress(typed);
  // Only a whole address is read, so typing needs no debounce.
  const checked = typed.toLowerCase();
  const membership = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "membership", checked],
    queryFn: ({ signal }) =>
      chainGateway.getWalletMembership(checked as Hex, signal),
    enabled: typedOk,
    staleTime: 5_000,
  });
  const readiness =
    typedOk && membership.data
      ? joinReadiness(
          membership.data,
          rejoinWaitMs,
          nowMs,
          identity.principalId
        )
      : null;
  // The identity control rule (rule version 11): whether a join this wallet
  // signs waits, or can't start at all.
  const control = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "control", identity.principalId],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityControl(identity.principalId, signal),
    staleTime: 5_000,
    // A failed or empty read is asked again in a moment, as this section
    // says.
    refetchInterval: (query) =>
      query.state.status === "error" || query.state.data === null
        ? 10_000
        : false,
  });
  // A started join's row words its check from the same read as the
  // section: a later failed read is failed there too, though cached.
  const controlStatus = CONTROL_STATUS[controlReadState(control)];
  const start =
    control.data === undefined ? null : joinStart(control.data, wallet, nowMs);
  const blockedText = joinBlockedText(
    locale,
    start,
    control.data?.seniors === 0
  );
  const waits = start?.kind === "waits" ? start : null;
  const waitDate =
    waits === null ? null : utcDayText(locale, waits.appliesFromMs);
  // In place of the form: the join already started, or why none can start.
  const rules = rulesInForceOf(policyRead, control);
  const policyJoin = policyJoinOf(rules, policyRead, wallet);
  const policyLeave = policyLeaveOf(rules, policyRead, wallet);
  const leaveHintText = leaveHintOf(locale, policyLeave);
  // Only this wallet can leave, and never as the identity's last wallet.
  const mayLeave =
    identity.wallets.length > 1 &&
    identity.wallets.some((item) => sameWallet(item, wallet));
  const waitingHint = waiting
    ? t(locale, "chainIdentity.wallets.oneAtATime", {
        wallet: shortHex(waiting.joiningWallet),
      })
    : blockedText;
  // Under a policy whose rule needs more than this wallet, no join starts
  // here: this page can't collect the other approvals.
  const joinHint = joinRulesHint(locale, policyJoin) ?? waitingHint;
  const addBodyKey = addBodyKeyOf(policyJoin);
  const joinNoteKey =
    waitDate === null
      ? "chainIdentity.wallets.joinNote"
      : "chainIdentity.wallets.joinNoteWaits";
  // Add needs both reads in: this section's control read, and the page's
  // policy read where it gives one. Until then it shows one line only.
  const addReads = bothReads(
    controlReadState(control),
    policyReadState(policyRead)
  );
  // Leave needs only the read that decides it: the page's policy read
  // where it gives one, else this section's control read.
  const leaveReads =
    policyRead === undefined
      ? controlReadState(control)
      : policyReadState(policyRead);
  // Where the leave line under the wallets says adding waits too.
  const addSaidAbove =
    addReads === "failed" && mayLeave && policyLeave === "error";
  const addLine = addReadsLine(locale, addReads, addSaidAbove);
  const canJoin =
    typedOk &&
    readiness?.kind === "free" &&
    waiting === undefined &&
    start !== null &&
    blockedText === null &&
    (policyJoin === "none" || policyJoin === "alone");
  // Under a policy, only where this wallet's signature alone does.
  const canLeave = mayLeave && LEAVE_OFFERED.has(policyLeave);

  // A confirm open when a read it rests on goes out again or fails is
  // withdrawn: no fee or Sign shows from a read that may be out of date.
  const cancelJoin = join.cancel;
  const joinConfirming = join.state.kind === "confirm";
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-adjust-state-on-prop-change, react-you-might-not-need-an-effect/no-derived-state -- A read that fails after the confirm opened arrives from the query, with no user event; the confirm is withdrawn when it does.
    if (addReads !== "in" && joinConfirming) cancelJoin();
  }, [addReads, joinConfirming, cancelJoin]);
  const cancelLeave = leave.cancel;
  const leaveConfirming = leave.state.kind === "confirm";
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-pass-data-to-parent, react-you-might-not-need-an-effect/no-derived-state -- A read that fails after the confirm opened arrives from the query, with no user event; the confirm is withdrawn when it does.
    if (leaveReads !== "in" && leaveConfirming) cancelLeave();
  }, [leaveReads, leaveConfirming, cancelLeave]);

  const joinShown = confirmWhileRead(
    join.state.kind === "held" && waiting === undefined
      ? { kind: "idle" }
      : join.state,
    addReads
  );
  // With nothing of its own to show, Add a wallet shows no heading either:
  // no started join, no join under way, and the leave line says it waits.
  const addBlockEmpty =
    addSaidAbove && started.length === 0 && joinShown.kind === "idle";

  const readinessText = addWalletHint(locale, {
    typed,
    typedOk,
    readiness,
    principalId: identity.principalId,
    checking: membership.isFetching,
    error: membership.isError ? membership.error : null,
  });

  const startLeave = () => {
    setLeaveHandedOff(false);
    void leave.prepare(async () => {
      // Checked first: a refused wallet gets no draft.
      signer(config);
      const operation = identityRemove(identity.principalId, wallet, wallet);
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: "identity",
      };
    });
  };

  // A wallet another list on the page tags is not tagged again here.
  const tagged = (item: string) =>
    !compact?.listedElsewhere.some((listed) => sameWallet(listed, item));

  // Shown only while the wallet is asked to confirm leaving.
  const leaveText = leaveNote(locale, {
    rejoinWaitMs,
    nowMs,
    rules: leaveRulesNote(locale, policyLeave, policyRead, wallet),
  });

  const startJoin = () => {
    if (!canJoin) {
      return;
    }
    const target = typed.toLowerCase() as Hex;
    setJoinTarget(target);
    void join.prepare(async () => {
      // Checked first: a refused wallet gets no sign-in prompt and no draft.
      signer(config);
      // The relay keeps the first signature for this wallet's 6529.io session.
      const { success } = await requestAuth();
      if (!success) {
        throw new ChainOperationError(
          "signer_mismatch",
          t(locale, "chainIdentity.wallets.signInFailed")
        );
      }
      const draft = await draftJoin(identity.principalId, wallet, target);
      return {
        draft,
        signer: walletSigner(config, wallet),
        payer: "identity",
        held: true,
        submit: async (signed, signature) => {
          await chainRelay.hold(signed, [
            { role: ROLE_SIGNER, key_type: 1, sig: signature },
          ]);
          startedJoins.save({
            txId: signed.txId,
            principalId: identity.principalId,
            identityWallet: wallet,
            joiningWallet: target,
            expiresAtMs: Number(signed.envelope.header["expiresAt"]),
          });
        },
      };
    });
  };

  return (
    <ChainSection
      id="chain-identity-wallets"
      heading={compact?.heading ?? t(locale, "chainIdentity.wallets.heading")}
      body={t(locale, bodyKeyOf(rules, control.data))}
    >
      <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0">
        {identity.wallets.map((item) => (
          <li
            key={item}
            className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-px-3 tw-py-2"
          >
            <span className="tw-min-w-0 tw-font-mono tw-text-sm tw-text-iron-200">
              {/* The address may break anywhere; its tags never do. */}
              <span className="tw-break-all" title={compact ? item : undefined}>
                {compact ? shortWallet(item) : item}
              </span>
              {tagged(item) && sameWallet(item, wallet) && (
                <span
                  className="tw-ml-2 tw-inline-block tw-whitespace-nowrap tw-font-sans tw-text-xs tw-text-iron-400"
                  data-wallet-tag=""
                >
                  {t(locale, "chainIdentity.wallets.current")}
                </span>
              )}
              {tagged(item) &&
                control.data?.decides &&
                isSenior(control.data, item) && (
                  <span
                    className="tw-ml-2 tw-inline-block tw-whitespace-nowrap tw-font-sans tw-text-xs tw-text-iron-400"
                    data-wallet-tag=""
                  >
                    {t(locale, "chainIdentity.wallets.longStanding")}
                  </span>
                )}
            </span>
            {canLeave && sameWallet(item, wallet) && (
              <Button
                variant="secondary"
                size="sm"
                disabled={leave.busy || leave.state.kind === "confirm"}
                aria-describedby="chain-identity-leave-hint"
                onClick={startLeave}
              >
                {t(locale, "chainIdentity.wallets.leave")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {mayLeave && leaveHintText !== null && (
        <p id="chain-identity-leave-hint" className={CHAIN_HINT_CLASS}>
          {leaveHintText}
        </p>
      )}
      <ChainActionStatus
        state={confirmWhileRead(
          shownBeforeHandOff(leave.state, leaveHandedOff),
          leaveReads
        )}
        note={leaveText}
        onConfirm={() => {
          // Nothing is signed from a read that went out under the confirm.
          if (leaveReads === "in") void leave.confirm();
        }}
        onCancel={leave.cancel}
      />
      {control.data && (
        <ChainWaitingChanges
          wallet={wallet}
          config={config}
          identity={identity}
          control={control.data}
          onChanged={onChanged}
        />
      )}

      <div
        className={
          addBlockEmpty
            ? undefined
            : "tw-mt-5 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4"
        }
      >
        {!addBlockEmpty && (
          <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "chainIdentity.wallets.addHeading")}
          </h3>
        )}
        {addReads === "in" && addBodyKey !== null && (
          <p className="tw-mb-3 tw-mt-1.5 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, addBodyKey, { time: joinWindow(locale) })}
          </p>
        )}
        {addReads === "in" && waits !== null && waitDate !== null && (
          <p className="tw-mb-3 tw-mt-0 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-200">
            {t(locale, "chainIdentity.wallets.joinWaits", {
              count: waits.seniors,
              days: waitDaysText(locale, waits.delayMs),
              date: waitDate,
            })}
          </p>
        )}
        {started.length > 0 && (
          <ul className="tw-mb-4 tw-mt-0 tw-list-none tw-space-y-3 tw-p-0">
            {started.map((item) => (
              <ChainStartedJoin
                key={item.txId}
                join={item}
                identity={identity}
                control={control.data ?? null}
                controlStatus={controlStatus}
                onChanged={onChanged}
              />
            ))}
          </ul>
        )}
        {addReads !== "in" && addLine !== null && (
          <p aria-live="polite" className={CHAIN_HINT_CLASS}>
            {addLine}
          </p>
        )}
        {addReads === "in" && joinHint === null && (
          <>
            <label
              htmlFor="chain-identity-join-wallet"
              className={CHAIN_LABEL_CLASS}
            >
              {t(locale, "chainIdentity.wallets.addLabel")}
            </label>
            <div className="tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center">
              <input
                id="chain-identity-join-wallet"
                className={`${CHAIN_INPUT_CLASS} tw-font-mono sm:tw-max-w-md`}
                value={joining}
                autoComplete="off"
                spellCheck={false}
                placeholder={t(locale, "chainIdentity.addressPlaceholder")}
                disabled={join.busy || join.state.kind === "confirm"}
                aria-invalid={typed !== "" && !canJoin}
                aria-describedby="chain-identity-join-hint"
                onChange={(event) => setJoining(event.target.value)}
              />
              <Button
                variant="primary"
                size="md"
                disabled={
                  !canJoin || join.busy || join.state.kind === "confirm"
                }
                onClick={startJoin}
              >
                {t(locale, "chainIdentity.wallets.addAction")}
              </Button>
            </div>
            <p
              id="chain-identity-join-hint"
              aria-live="polite"
              className={CHAIN_HINT_CLASS}
            >
              {readinessText}
            </p>
          </>
        )}
        {addReads === "in" && joinHint !== null && (
          <p className={CHAIN_HINT_CLASS}>{joinHint}</p>
        )}
        <ChainActionStatus
          state={joinShown}
          note={
            joinTarget === null
              ? undefined
              : t(locale, joinNoteKey, {
                  wallet: shortHex(joinTarget),
                  date: waitDate ?? "",
                })
          }
          onConfirm={() => {
            // Nothing is signed from a read that went out under the confirm.
            if (addReads === "in") void join.confirm();
          }}
          onCancel={join.cancel}
        />
      </div>
    </ChainSection>
  );
}
