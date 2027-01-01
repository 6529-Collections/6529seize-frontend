"use client";

import { useCallback, useState } from "react";
import type { Hex } from "viem";
import { useAccount, useConfig } from "wagmi";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import {
  NETWORK_PAGE_TITLE_CLASSES,
  NETWORK_REFERENCE_PAGE_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import Button from "@/components/utils/button/Button";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { formatUtcDateTime } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  getIdentityFreezeAtMs,
  getIdentitySwitchOnMs,
} from "@/lib/identity-move/schedule";
import { ChainSection } from "./chainIdentityUi";
import ChainFollowedStatus from "./ChainFollowedStatus";
import ChainIdentityCreate from "./ChainIdentityCreate";
import ChainIdentityFees from "./ChainIdentityFees";
import ChainIdentityHandle from "./ChainIdentityHandle";
import ChainIdentityProfile from "./ChainIdentityProfile";
import ChainIdentitySession from "./ChainIdentitySession";
import {
  ChainDelegationsLink,
  ChainIdentityBalances,
  ChainRatingSummary,
} from "./ChainIdentitySummary";
import ChainIdentityWallets from "./ChainIdentityWallets";
import ChainJoinRequests from "./ChainJoinRequests";
import { ChainRuleVersionContext } from "./chainRuleVersion";
import { mayStillGoIn, type ChainActionState } from "./useChainAction";
import { useChainIdentityData } from "./useChainIdentityData";

/**
 * `/network/identity`: the connected wallet's identity on the 6529 Network
 * and every change this site makes there.
 */
export default function ChainIdentityPage() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "chainIdentity.title"));
  const config = useConfig();
  const { address } = useAccount();
  const { seizeConnect } = useSeizeConnectContext();
  const wallet = address;
  const active = useChainIdentityActive();
  // /network/identity opens this page once its read of the wallet's
  // identity failed after its tries: the page shows that failure.
  const {
    identity,
    ops,
    ruleVersion,
    balances,
    given,
    session,
    pendingSession,
    refresh,
  } = useChainIdentityData(active ? wallet : undefined, {
    retryOnMount: false,
  });

  // Stable, so effects that refresh after a change run once per change.
  const changed = useCallback(() => {
    void refresh();
  }, [refresh]);
  // A create, join or leave a block took: their sections go once the
  // identity reads at the head, so the page shows where it stands until
  // final.
  const [included, setIncluded] = useState<{
    readonly txId: Hex;
    readonly final: boolean;
  } | null>(null);
  // While that change may still go in, the create form and the join
  // requests aren't offered: a second create could cost a fee. They come
  // back once it is final, refused at final, or its time passed.
  const [includedState, setIncludedState] = useState<ChainActionState | null>(
    null
  );
  const handOff = useCallback((txId: Hex, final: boolean) => {
    setIncluded({ txId, final });
    setIncludedState({ kind: "done", final });
  }, []);
  const holdCreateAndJoin =
    included !== null && includedState !== null && mayStillGoIn(includedState);

  const header = (
    <header className="tw-pb-6">
      <h1 className={NETWORK_PAGE_TITLE_CLASSES}>
        {t(locale, "chainIdentity.title")}
      </h1>
      <p className="tw-mb-0 tw-mt-2 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {t(locale, "chainIdentity.intro")}
      </p>
    </header>
  );

  if (!active) {
    const freezeAtMs = getIdentityFreezeAtMs();
    return (
      <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
        {header}
        <p role="status" className="tw-text-sm tw-text-iron-300">
          {freezeAtMs === null
            ? t(locale, "chainIdentity.notOpenNoDate")
            : t(locale, "chainIdentity.notOpen", {
                date: formatUtcDateTime(
                  locale,
                  getIdentitySwitchOnMs(freezeAtMs)
                ),
              })}
        </p>
      </div>
    );
  }

  if (!wallet) {
    return (
      <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
        {header}
        <ChainSection
          id="chain-identity-connect"
          heading={t(locale, "chainIdentity.summary.heading")}
          body={t(locale, "chainIdentity.connect.body")}
        >
          <Button variant="primary" size="md" onClick={seizeConnect}>
            {t(locale, "chainIdentity.connect.action")}
          </Button>
        </ChainSection>
      </div>
    );
  }

  if (identity.isError || ops.isError) {
    return (
      <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
        {header}
        <p role="alert" className="tw-text-sm tw-text-iron-300">
          {t(locale, "chainIdentity.page.readError")}
        </p>
        <Button
          variant="secondary"
          size="md"
          className="tw-mt-3"
          onClick={() => void refresh()}
        >
          {t(locale, "chainIdentity.retry")}
        </Button>
      </div>
    );
  }

  if (identity.isPending || ops.isPending) {
    // Once a try has failed, the next is coming: say so, with Try again.
    const slow = identity.failureCount > 0 || ops.failureCount > 0;
    return (
      <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
        {header}
        <p
          role="status"
          className={`tw-text-sm ${slow ? "tw-text-iron-300" : "tw-text-iron-400"}`}
        >
          {t(
            locale,
            slow ? "chainIdentity.page.slow" : "chainIdentity.page.loading"
          )}
        </p>
        {slow ? (
          <Button
            variant="secondary"
            size="md"
            className="tw-mt-3"
            onClick={() => void refresh()}
          >
            {t(locale, "chainIdentity.retry")}
          </Button>
        ) : null}
      </div>
    );
  }

  const current = identity.data;
  const rejoinWaitMs =
    typeof ops.data.rejoinWaitMs === "number" ? ops.data.rejoinWaitMs : null;

  const page = (
    <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
      {header}
      <div className="tw-max-w-4xl tw-space-y-4">
        {included && (
          <div id="chain-identity-included">
            <ChainFollowedStatus
              key={included.txId}
              txId={included.txId}
              final={included.final}
              onMove={changed}
              onState={setIncludedState}
            />
            {holdCreateAndJoin && !current && (
              <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300">
                {t(locale, "chainIdentity.action.createJoinAfterFinal")}
              </p>
            )}
          </div>
        )}
        {!current && !holdCreateAndJoin && (
          <ChainJoinRequests
            wallet={wallet}
            config={config}
            rejoinWaitMs={rejoinWaitMs}
            onChanged={changed}
            onIncluded={handOff}
          />
        )}
        <ChainIdentityBalances
          identity={current}
          balances={balances.data}
          ruleVersion={ruleVersion}
        />

        {current && (
          <ChainRatingSummary
            locale={locale}
            identity={current}
            given={given.data}
          />
        )}

        <ChainIdentityFees
          wallet={wallet}
          config={config}
          principalId={current?.principalId ?? null}
          currencyAsset={ops.data.currencyAsset}
          walletBalance={balances.data?.wallet ?? null}
          identityBalance={balances.data?.identity ?? null}
          ruleVersion={ruleVersion}
          onChanged={changed}
        />

        {!current && !holdCreateAndJoin && (
          <ChainIdentityCreate
            needsFees={balances.data?.wallet === 0n && !balances.isError}
            wallet={wallet}
            config={config}
            rejoinWaitMs={rejoinWaitMs}
            onChanged={changed}
            onIncluded={handOff}
          />
        )}

        {current && (
          <>
            <ChainIdentityHandle
              wallet={wallet}
              config={config}
              principalId={current.principalId}
              currentHandle={current.handle}
              claim={current.handleClaim ?? null}
              totalTdh={current.level?.tdh ?? null}
              onChanged={changed}
            />
            <ChainIdentityProfile
              wallet={wallet}
              config={config}
              identity={current}
              sessionKey={session.data ?? null}
              onChanged={changed}
            />
            <ChainIdentityWallets
              wallet={wallet}
              config={config}
              identity={current}
              rejoinWaitMs={rejoinWaitMs}
              onChanged={changed}
              onIncluded={handOff}
            />
            <ChainIdentitySession
              wallet={wallet}
              config={config}
              principalId={current.principalId}
              sessionKey={session.data ?? null}
              pendingKey={pendingSession.data ?? null}
              onChanged={changed}
            />
            <ChainDelegationsLink />
          </>
        )}
      </div>
    </div>
  );
  // Fee lines in every section below follow the chain's rule version.
  return (
    <ChainRuleVersionContext value={ruleVersion}>
      {page}
    </ChainRuleVersionContext>
  );
}
