"use client";

import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { OP_VOTE_SET } from "@/lib/chain-identity/identityOps";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { formatDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { draftOperation } from "@/lib/chain-identity/operation";
import { moneyRulesOf } from "@/lib/chain-identity/feePayer";
import {
  dropPendingSessionKey,
  forgetSessionKey,
  keepPendingSessionKey,
  promotePendingSessionKey,
  planSession,
  SESSION_LIFETIME_DAYS,
  sessionGrantOperation,
  sessionKeyCanSign,
  sessionRevokeOperation,
  type SessionPlan,
} from "@/lib/chain-identity/session";
import {
  canHoldSessionKey,
  type PendingSessionKey,
  type StoredSessionKey,
} from "@/lib/chain-identity/sessionKey";
import { walletSigner } from "@/lib/chain-identity/signers";
import { formatFake6529 } from "./chainAmount";
import ChainActionStatus from "./ChainActionStatus";
import { ChainSection } from "./chainIdentityUi";
import { useChainRuleVersion } from "./chainRuleVersion";
import { mayStillGoIn, useChainAction } from "./useChainAction";

/** Who pays the key's fees, by the chain's fee rules. */
const BUDGET_COPY = {
  identity: "chainIdentity.session.budget",
  wallets: "chainIdentity.session.budgetWallets",
  unknown: "chainIdentity.session.budgetUnknown",
} as const;

/**
 * "Enable chain actions on this browser": one wallet signature grants a key
 * kept in this browser PROFILE_REPLACE and RATING_SET for 30 days, and once
 * waves have moved, VOTE_SET and POLL_BALLOT_SET too.
 */
export default function ChainIdentitySession({
  wallet,
  config,
  principalId,
  sessionKey,
  pendingKey,
  note,
  onChanged,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly principalId: Hex;
  readonly sessionKey: StoredSessionKey | null;
  /** A new key whose grant a block holds, not final yet: it signs nothing. */
  readonly pendingKey?: PendingSessionKey | null | undefined;
  /** A line under the heading: on the identity page, the wallet that signs. */
  readonly note?: ReactNode;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const budgetKey = BUDGET_COPY[moneyRulesOf(useChainRuleVersion())];
  const supported = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "key-support"],
    queryFn: canHoldSessionKey,
    staleTime: Infinity,
  });
  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const chainWavesActive = useChainWavesActive();
  // A key that can't sign votes is offered them only once the chain runs
  // VOTE_SET: a new grant before that would leave votes out again.
  const keyLacksVotes =
    sessionKey !== null && !sessionKeyCanSign(sessionKey, OP_VOTE_SET);
  const chainRunsVotes = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "runs-vote-set"],
    queryFn: async () =>
      (await chainGateway.getOps()).ops?.some(
        (op) => op.opType === OP_VOTE_SET
      ) ?? false,
    enabled: chainWavesActive && keyLacksVotes,
    staleTime: 60_000,
  });
  const action = useChainAction(
    () => {
      setPlan(null);
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  // A new key waiting for its grant: nothing more to give until then.
  const pendingNote = pendingKey ? (
    <p className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-300">
      {t(locale, "chainIdentity.session.pending")}
    </p>
  ) : null;

  const enable = () => {
    void action.prepare(async () => {
      const next = await planSession(principalId, wallet, Date.now());
      setPlan(next);
      const operation = sessionGrantOperation(principalId, wallet, next);
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: "identity",
        // The key is kept as soon as a block holds its grant, as pending:
        // until then it lives only in this page, and a page closed before
        // the block is final would lose it with its grant paid for. It
        // signs nothing, and a current key stays this browser's key, until
        // the grant is final; the page checks a pending key when it loads.
        afterIncluded: (draft) =>
          keepPendingSessionKey(principalId, next, draft),
        // Once final it is this browser's key; a final refusal drops it.
        afterFinal: async (_draft, outcome) => {
          await (outcome === "final"
            ? promotePendingSessionKey(principalId, next.pair.keyId)
            : dropPendingSessionKey(principalId, next.pair.keyId));
          onChanged();
        },
      };
    });
  };

  const disable = (record: StoredSessionKey) => {
    void action.prepare(async () => {
      const operation = await sessionRevokeOperation(
        principalId,
        wallet,
        record
      );
      if (operation === null) {
        // The grant already ended on the chain: only this browser's copy is left.
        await forgetSessionKey(principalId);
        onChanged();
        return null;
      }
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: "identity",
        // Forgotten as soon as a block holds the revoke, so the page shows
        // the key off with the change done. Nothing waits for final: a
        // revoke a final block refused leaves a grant no browser holds a
        // key for, which ends at its expiry.
        afterIncluded: () => forgetSessionKey(principalId),
      };
    });
  };

  if (supported.data === false) {
    return (
      <ChainSection
        id="chain-identity-session"
        heading={t(locale, "chainIdentity.session.heading")}
        note={note}
        body={t(locale, "chainIdentity.session.unsupported")}
      />
    );
  }

  if (sessionKey) {
    // A key enrolled before votes reached the 6529 Network can't sign them;
    // a new grant for a new key adds them.
    const needsVotes =
      chainWavesActive &&
      keyLacksVotes &&
      chainRunsVotes.data === true &&
      !pendingKey;
    return (
      <ChainSection
        id="chain-identity-session"
        heading={t(locale, "chainIdentity.session.heading")}
        note={note}
        body={t(locale, "chainIdentity.session.onBody", {
          date: formatDate(locale, sessionKey.expiresAtMs, {
            dateStyle: "medium",
          }),
        })}
      >
        {pendingNote}
        {needsVotes && (
          <>
            <p className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-300">
              {t(locale, "wavesMove.session.votesMissing")}
            </p>
            <Button
              variant="primary"
              size="md"
              className="tw-mb-3 tw-mr-3"
              disabled={action.busy || action.state.kind === "confirm"}
              onClick={enable}
            >
              {t(locale, "wavesMove.session.addVotes")}
            </Button>
          </>
        )}
        <Button
          variant="secondary"
          size="md"
          disabled={action.busy || action.state.kind === "confirm"}
          onClick={() => disable(sessionKey)}
        >
          {t(locale, "chainIdentity.session.disable")}
        </Button>
        <ChainActionStatus
          state={action.state}
          onConfirm={() => void action.confirm()}
          onCancel={action.cancel}
        />
      </ChainSection>
    );
  }

  return (
    <ChainSection
      id="chain-identity-session"
      heading={t(locale, "chainIdentity.session.heading")}
      note={note}
      body={t(locale, "chainIdentity.session.offBody", {
        days: SESSION_LIFETIME_DAYS,
      })}
    >
      {pendingNote}
      {plan && (
        <p className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-300">
          {t(locale, budgetKey, {
            amount: formatFake6529(locale, plan.feeBudget, true),
          })}
        </p>
      )}
      {!pendingKey && !mayStillGoIn(action.state) && (
        <Button
          variant="primary"
          size="md"
          disabled={
            action.busy ||
            action.state.kind === "confirm" ||
            supported.data !== true
          }
          onClick={enable}
        >
          {t(locale, "chainIdentity.session.enable")}
        </Button>
      )}
      <ChainActionStatus
        state={action.state}
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
      />
    </ChainSection>
  );
}
