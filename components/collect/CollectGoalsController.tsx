"use client";

import Button from "@/components/utils/button/Button";
import type { ApiCollectCatalog } from "@/generated/models/ApiCollectCatalog";
import type { ApiCollectPlan } from "@/generated/models/ApiCollectPlan";
import type { ApiCollectPlanRequest } from "@/generated/models/ApiCollectPlanRequest";
import { ApiCollectPlanStateEnum } from "@/generated/models/ApiCollectPlan";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  advanceCollectPlan,
  createCollectPlan,
} from "@/services/api/collect-api";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isAddress, parseEther, zeroAddress } from "viem";
import { collectAnalysisRequest, collectGoalOptions } from "./collect.adapters";
import type { CollectGoalDraft } from "./collect.types";
import CollectGoalForm from "./CollectGoalForm";
import type { CollectCompletionSelection } from "./CollectCompletionControls";
import CollectDeliveryControl from "./CollectDeliveryControl";
import { isPositiveEthAmount } from "./collect-form.validation";
import {
  collectProfileWallets,
  defaultCollectRecipient,
} from "./collect-recipient.helpers";
import type { ConfirmedMarketPurchase } from "./market-activity-store";
import type { CollectGoalBuild } from "./collect-goal-refresh";
import { useCollectGoalRefresh } from "./useCollectGoalRefresh";

const MAX_STALLED_SCAN_ATTEMPTS = 8;
const MAX_SCAN_ATTEMPTS = 2000 + MAX_STALLED_SCAN_ATTEMPTS;
const INITIAL_SCAN_DELAY_MS = 350;
const MAX_SCAN_DELAY_MS = 5000;

export default function CollectGoalsController({
  draft,
  catalog,
  catalogFailed = false,
  onRetryCatalog,
  profile,
  payingWallet,
  onChange,
  onPlan,
  onConnect,
  completion,
  revision = 0,
  purchases = [],
}: {
  readonly draft: CollectGoalDraft;
  readonly catalog: ApiCollectCatalog | undefined;
  readonly catalogFailed?: boolean;
  readonly onRetryCatalog?: () => void;
  readonly profile: ApiIdentity | null;
  readonly payingWallet?: string | undefined;
  readonly onChange: (draft: CollectGoalDraft) => void;
  readonly onPlan: (plan: ApiCollectPlan | null) => void;
  readonly onConnect: () => void;
  readonly completion?: CollectCompletionSelection;
  readonly revision?: number;
  readonly purchases?: readonly ConfirmedMarketPurchase[];
}) {
  const locale = useBrowserLocale();
  const defaultRecipient = defaultCollectRecipient(profile, payingWallet);
  const [delivery, setDelivery] = useState<{
    chosen?: string;
    recipient: string;
    revision: number;
  }>({
    recipient: defaultRecipient,
    revision: 0,
  });
  const recipient = delivery.chosen ?? defaultRecipient;
  if (delivery.recipient !== recipient) {
    setDelivery({ recipient, revision: delivery.revision + 1 });
  }
  const publishedRecipient = useRef(recipient);
  useLayoutEffect(() => {
    if (publishedRecipient.current !== recipient) {
      publishedRecipient.current = recipient;
      onPlan(null);
    }
  }, [recipient, onPlan]);
  const scope = JSON.stringify([
    revision,
    draft,
    catalog?.version,
    profile?.id,
    collectProfileWallets(profile)
      .map((wallet) => wallet.wallet.toLowerCase())
      .sort((left, right) => left.localeCompare(right)),
    delivery.revision,
  ]);
  const [storedPlan, setStoredPlan] = useState<{
    scope: string;
    plan: ApiCollectPlan;
  } | null>(null);
  const plan = storedPlan?.scope === scope ? storedPlan.plan : null;
  const [submittedScope, setSubmittedScope] = useState<string | null>(null);
  const [build, setBuild] = useState<CollectGoalBuild | null>(null);
  const requestEpoch = useRef(0);
  useLayoutEffect(
    () => () => {
      requestEpoch.current += 1;
    },
    [scope]
  );
  const [scanError, setScanError] = useState(false);
  const [recipientError, setRecipientError] = useState(false);
  const [budgetError, setBudgetError] = useState(false);
  const scanProgress = useRef({ attempts: 0, stalled: 0 });
  const create = useMutation({
    mutationFn: (request: ApiCollectPlanRequest) => createCollectPlan(request),
  });
  const creating = create.isPending && submittedScope === scope;
  const scanning = plan?.state === ApiCollectPlanStateEnum.Scanning;
  const refreshPhase = useCollectGoalRefresh({
    build: build?.scope === scope ? build : null,
    plan,
    purchases,
    onStart: () => onPlan(null),
    onPlan: (next) => {
      scanProgress.current = { attempts: 0, stalled: 0 };
      setScanError(false);
      setStoredPlan({ scope, plan: next });
      onPlan(next);
    },
  });
  const refreshing =
    refreshPhase === "waiting" || refreshPhase === "rebuilding";
  useEffect(() => {
    if (plan?.state !== ApiCollectPlanStateEnum.Scanning || scanError) return;
    const abort = new AbortController();
    const timer = globalThis.setTimeout(
      () => {
        scanProgress.current.attempts += 1;
        void advanceCollectPlan(plan.id, abort.signal)
          .then((next) => {
            if (!abort.signal.aborted) {
              scanProgress.current.stalled =
                next.checked_asset_count > plan.checked_asset_count
                  ? 0
                  : scanProgress.current.stalled + 1;
              setStoredPlan({ scope, plan: next });
              onPlan(next);
              if (
                next.state === ApiCollectPlanStateEnum.Scanning &&
                (scanProgress.current.stalled >= MAX_STALLED_SCAN_ATTEMPTS ||
                  scanProgress.current.attempts >= MAX_SCAN_ATTEMPTS)
              )
                setScanError(true);
            }
          })
          .catch(() => {
            if (!abort.signal.aborted) setScanError(true);
          });
      },
      Math.min(
        INITIAL_SCAN_DELAY_MS * 2 ** scanProgress.current.stalled,
        MAX_SCAN_DELAY_MS
      )
    );
    return () => {
      abort.abort();
      globalThis.clearTimeout(timer);
    };
  }, [plan, scanError, onPlan, scope]);
  const submit = (value: CollectGoalDraft) => {
    if (!profile?.id || !catalog) return;
    const validBudget =
      value.budgetEth === "" || isPositiveEthAmount(value.budgetEth);
    setBudgetError(!validBudget);
    if (!validBudget) return;
    const valid =
      isAddress(recipient) && recipient.toLowerCase() !== zeroAddress;
    setRecipientError(!valid);
    if (!valid) return;
    scanProgress.current = { attempts: 0, stalled: 0 };
    setScanError(false);
    onPlan(null);
    setStoredPlan(null);
    setSubmittedScope(scope);
    requestEpoch.current += 1;
    const epoch = requestEpoch.current;
    const request = {
      goal: collectAnalysisRequest(profile.id, catalog, value),
      options: {
        ...(value.budgetEth === ""
          ? {}
          : { budget_wei: parseEther(value.budgetEth).toString() }),
        recipient,
      },
    };
    setBuild({ scope, generation: epoch, startedAt: Date.now(), request });
    create.mutate(request, {
      onSuccess: (next) => {
        if (epoch !== requestEpoch.current) return;
        setStoredPlan({ scope, plan: next });
        onPlan(next);
      },
    });
  };
  const requestError =
    (create.isError && submittedScope === scope) || refreshPhase === "error"
      ? t(locale, "collect.error.analysis")
      : undefined;
  let definitionsStatus: "ready" | "error" | "loading" = "loading";
  if (catalog) definitionsStatus = "ready";
  else if (catalogFailed) definitionsStatus = "error";
  return (
    <div className="tw-space-y-4">
      <CollectGoalForm
        draft={draft}
        budgetOptional
        {...(completion ? { completion } : {})}
        definitions={collectGoalOptions(catalog, draft, locale)}
        definitionsStatus={definitionsStatus}
        onRetryDefinitions={onRetryCatalog}
        profile={
          profile?.id
            ? { id: profile.id, displayName: profile.handle ?? profile.display }
            : null
        }
        loading={creating || scanning || refreshing}
        error={
          budgetError ? t(locale, "collect.goal.invalidBudget") : requestError
        }
        onChange={(value) => {
          setBudgetError(false);
          requestEpoch.current += 1;
          setStoredPlan(null);
          onPlan(null);
          onChange(value);
        }}
        onSubmit={submit}
        onConnect={onConnect}
      />
      {profile?.id && (
        <div>
          <CollectDeliveryControl
            mobileSheet
            profile={profile}
            {...(payingWallet ? { payingWallet } : {})}
            value={recipient}
            disabled={creating}
            invalid={recipientError}
            errorId="collect-goal-recipient-error"
            onChange={(address) => {
              setDelivery({
                chosen: address,
                recipient: address,
                revision: delivery.revision + 1,
              });
              setRecipientError(false);
              requestEpoch.current += 1;
              setStoredPlan(null);
              publishedRecipient.current = address;
              onPlan(null);
            }}
          />
          {recipientError && (
            <p
              id="collect-goal-recipient-error"
              role="alert"
              className="tw-text-sm tw-text-red"
            >
              {t(locale, "collect.trade.invalid.recipient")}
            </p>
          )}
        </div>
      )}
      {scanning && (
        <p role="status" className="tw-text-sm tw-text-iron-300">
          {t(locale, "collect.plan.scanning", {
            checked: plan.checked_asset_count,
            total: plan.total_asset_count,
          })}
        </p>
      )}
      {refreshPhase && refreshPhase !== "error" && (
        <p role="status" className="tw-text-sm tw-text-iron-300">
          {t(
            locale,
            refreshPhase === "pending"
              ? "collect.goal.updatePending"
              : "collect.goal.updatingAfterPurchase"
          )}
        </p>
      )}
      {plan && scanError && (
        <div role="alert" className="tw-space-y-3 tw-text-sm tw-text-iron-300">
          <p>{t(locale, "collect.plan.scanError")}</p>
          <Button
            variant="secondary"
            onClick={() => {
              scanProgress.current = { attempts: 0, stalled: 0 };
              setScanError(false);
            }}
          >
            {t(locale, "collect.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
