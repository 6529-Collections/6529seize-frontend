"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useDebounce } from "react-use";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { isTestnetHandle } from "@/helpers/chainHandle";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { ChainHandleClaim } from "@/lib/chain-identity/gatewayHandle";
import { handleClaim, normalizeHandle } from "@/lib/chain-identity/identityOps";
import { draftOperation } from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import HandleGuidance, { handleText } from "./HandleGuidance";
import { useChainRuleVersion } from "./chainRuleVersion";
import ChainActionStatus from "./ChainActionStatus";
import IdentityFormPanel, {
  HELP,
  INPUT,
  LABEL,
  ROW_FIRST,
} from "./IdentityFormPanel";
import { useChainAction } from "./useChainAction";

const STATUS_COPY: Record<string, MessageKey> = {
  free: "chainIdentity.handle.available",
  claimed: "chainIdentity.handle.claimed",
  reserved: "chainIdentity.handle.reserved",
  invalid: "chainIdentity.handle.invalid",
};

interface HandleAnswer {
  readonly handle: string;
  readonly available: boolean;
  readonly status: string;
  readonly claimable?: boolean;
  readonly handleClaim?: ChainHandleClaim;
}

/** Handles of 3 and 4 characters, held back while short names are closed. */
const isShortHandle = (handle: string): boolean =>
  handle.length === 3 || handle.length === 4;

// A reader can still return a TDH approval after status switches to Rule 21.
// The Level-based response includes a uint16 minimum, even when it is zero.
function confirmsLevelClaim(claim: ChainHandleClaim | undefined): boolean {
  if (claim?.eligible !== true || claim.reason !== null) return false;
  const { minLevel } = claim;
  return (
    typeof minLevel === "number" &&
    Number.isInteger(minLevel) &&
    minLevel >= 0 &&
    minLevel <= 65535
  );
}

function claimBlockedCopy(
  locale: SupportedLocale,
  claim: ChainHandleClaim | null | undefined,
  nextRules: boolean
): string | null {
  if (nextRules && claim?.reason === "level") {
    return t(locale, "chainIdentity.onboarding.lowLevel");
  }
  if (claim?.reason === "wait" && claim.nextClaimAt !== null) {
    return t(
      locale,
      nextRules
        ? "chainIdentity.onboarding.waitNext"
        : "chainIdentity.handle.wait",
      {
        date: formatUtcDateTime(locale, claim.nextClaimAt),
      }
    );
  }
  if (!nextRules && claim?.reason === "tdh") {
    if (claim.seasonedTdh === null) {
      return t(locale, "chainIdentity.onboarding.unknown", {
        min: formatDecimalString(locale, claim.minTdh),
      });
    }
    return t(locale, "chainIdentity.onboarding.known", {
      min: formatDecimalString(locale, claim.minTdh),
      have: formatDecimalString(locale, claim.seasonedTdh),
    });
  }
  return null;
}

/**
 * What the chain says about the typed handle, for this identity, in words.
 * When the section already says why the identity can't claim yet, the hint
 * doesn't repeat it.
 */
function answerCopy(
  locale: SupportedLocale,
  answer: HandleAnswer,
  shortHeld: boolean,
  nextRules: boolean
): string {
  if (!answer.available) {
    return t(
      locale,
      STATUS_COPY[answer.status] ?? "chainIdentity.handle.claimed"
    );
  }
  const claim = answer.handleClaim;
  if (shortHeld || claim?.reason === "short") {
    return t(locale, "chainIdentity.handle.short");
  }
  if (answer.claimable === false || claim?.eligible === false) {
    return t(locale, "chainIdentity.onboarding.notYet");
  }
  if (!nextRules && claim?.reason === "tdh_unchecked") {
    return t(locale, "chainIdentity.handle.availableTdhLater", {
      min: formatDecimalString(locale, claim.minTdh),
    });
  }
  return t(locale, "chainIdentity.handle.available");
}

function normalizeClaim(input: string, nextRules: boolean): string | null {
  const name = input.trim().toLowerCase();
  if (nextRules && isTestnetHandle(name)) return name;
  return normalizeHandle(input);
}

export default function ChainIdentityHandle(props: HandleEditorProps) {
  const version = useChainRuleVersion();
  return (
    <HandleEditor
      key={`${props.wallet}:${props.principalId}`}
      {...props}
      version={version}
    />
  );
}

interface HandleEditorProps {
  readonly embedded?: boolean;
  readonly wallet: Hex;
  readonly config: Config;
  readonly principalId: Hex;
  readonly currentHandle: string | null;
  /** The identity's own read of whether it may claim; null: not given. */
  readonly claim: ChainHandleClaim | null;
  readonly onChanged: () => void;
}

function HandleEditor({
  wallet,
  config,
  principalId,
  currentHandle,
  claim,
  onChanged,
  embedded = false,
  version,
}: HandleEditorProps & { readonly version: number | null }) {
  const locale = useBrowserLocale();
  const [input, setInput] = useState("");
  const [debounced, setDebounced] = useState("");
  useDebounce(() => setDebounced(input), 400, [input]);
  const action = useChainAction(
    () => {
      setInput("");
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  const nextRules = version !== null && version >= 21;
  const strict = version === null || version >= 19;
  const handle = normalizeClaim(debounced, nextRules);
  const inputRef = useRef<HTMLInputElement>(null);
  const availability = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "handle", handle, principalId, version],
    queryFn: ({ signal }) =>
      chainGateway.getHandle(handle as string, signal, principalId),
    enabled: handle !== null && handle !== currentHandle,
    staleTime: 5_000,
  });
  const normalized = normalizeClaim(input, nextRules);
  const typed = input.trim() !== "";
  const invalid = typed && normalized === null;
  const earlyTestnet =
    !nextRules && isTestnetHandle(input.trim().toLowerCase());
  const same = typed && normalized !== null && normalized === currentHandle;
  const checking = handle !== null && handle === normalized && !same;
  const exact = checking && availability.data?.handle === handle;
  const answer = exact && !availability.isError ? availability.data : undefined;
  const specific = answer?.handleClaim;
  const fallback = nextRules && claim?.reason !== "wait" ? null : claim;
  const eligibility = specific ?? fallback;
  const shortNamesClosed = (eligibility ?? claim)?.shortNamesOpen === false;
  const shortHeld =
    shortNamesClosed && handle !== null && isShortHandle(handle);
  // Rule 21 checks regular and T- names separately. Only the answer for
  // the typed name can confirm a claim, even if the identity looks eligible.
  const unconfirmedClaim =
    nextRules && answer?.claimable === true && !confirmsLevelClaim(specific);
  const uncertain =
    strict &&
    answer?.available === true &&
    !shortHeld &&
    (typeof answer.claimable !== "boolean" ||
      eligibility?.reason === "tdh_unchecked" ||
      eligibility?.reason === "level_unchecked" ||
      unconfirmedClaim);
  const failed =
    checking &&
    (availability.isError || (availability.isSuccess && !exact) || uncertain);
  const claimable =
    !failed &&
    !availability.isFetching &&
    answer?.available === true &&
    answer.claimable !== false &&
    eligibility?.eligible !== false &&
    !shortHeld;
  const blocked = claimBlockedCopy(locale, eligibility, nextRules);
  const explainTdh =
    eligibility?.reason === "tdh" &&
    version !== null &&
    version >= 19 &&
    !nextRules;
  const description = [
    blocked !== null && "chain-identity-handle-reason",
    explainTdh && "chain-identity-handle-tdh",
    "chain-identity-handle-hint",
  ]
    .filter(Boolean)
    .join(" ");
  let hint: string;
  if (earlyTestnet) {
    hint = t(locale, "chainIdentity.onboarding.early");
  } else if (invalid) {
    hint = t(
      locale,
      nextRules
        ? "chainIdentity.onboarding.invalidNext"
        : "chainIdentity.handle.invalid"
    );
  } else if (same) {
    hint = t(locale, "chainIdentity.onboarding.same");
  } else if (failed) {
    hint = t(locale, "chainIdentity.onboarding.retry");
  } else if (answer) {
    hint = answerCopy(
      locale,
      { ...answer, ...(eligibility ? { handleClaim: eligibility } : {}) },
      shortHeld,
      nextRules
    );
  } else if (typed) {
    hint = t(locale, "chainIdentity.onboarding.checking");
  } else if (nextRules) {
    hint = t(locale, "chainIdentity.onboarding.futureHint");
  } else {
    hint = t(
      locale,
      shortNamesClosed
        ? "chainIdentity.handle.hintLong"
        : "chainIdentity.handle.hint"
    );
  }

  const start = () => {
    if (handle === null || !claimable) {
      return;
    }
    void action.prepare(async () => {
      const operation = handleClaim(
        principalId,
        wallet,
        handle,
        currentHandle ?? ""
      );
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: "identity",
      };
    });
  };

  return (
    <IdentityFormPanel
      id="chain-identity-handle"
      heading={t(locale, "chainIdentity.handle.heading")}
      embedded={embedded}
    >
      <div className={ROW_FIRST}>
        <div>
          <p className={HELP}>
            {t(
              locale,
              currentHandle === null
                ? "chainIdentity.onboarding.ready"
                : "chainIdentity.onboarding.change"
            )}
          </p>
          <HandleGuidance tdhId="chain-identity-handle-tdh" />
        </div>
        <div className="tw-min-w-0">
          <div aria-live="polite" aria-atomic="true">
            {blocked !== null && (
              <p
                id="chain-identity-handle-reason"
                className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-200"
              >
                {handleText(locale, blocked)}
              </p>
            )}
          </div>
          <label htmlFor="chain-identity-handle-input" className={LABEL}>
            {t(locale, "chainIdentity.handle.label")}
          </label>
          <div className="tw-flex tw-flex-col tw-gap-3 @lg/own:tw-flex-row @lg/own:tw-items-center">
            <input
              id="chain-identity-handle-input"
              dir="ltr"
              ref={inputRef}
              className={`${INPUT} @lg/own:tw-max-w-sm`}
              value={input}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              disabled={action.busy || action.state.kind === "confirm"}
              aria-invalid={invalid}
              aria-describedby={description}
              onChange={(event) => setInput(event.target.value)}
            />
            <Button
              variant="primary"
              size="md"
              disabled={
                !claimable || action.busy || action.state.kind === "confirm"
              }
              onClick={start}
            >
              {t(
                locale,
                currentHandle === null
                  ? "chainIdentity.handle.action"
                  : "chainIdentity.handle.actionChange"
              )}
            </Button>
          </div>
          <p
            id="chain-identity-handle-hint"
            aria-live="polite"
            className={`${HELP} tw-mt-2`}
          >
            {handleText(locale, hint)}
          </p>
          {failed && (
            <Button
              variant="secondary"
              size="md"
              disabled={action.busy || availability.isFetching}
              onClick={() => {
                inputRef.current?.focus();
                void availability.refetch();
              }}
            >
              {t(locale, "chainIdentity.retry")}
            </Button>
          )}
          <ChainActionStatus
            state={action.state}
            onConfirm={() => void action.confirm()}
            onCancel={action.cancel}
          />
        </div>
      </div>
    </IdentityFormPanel>
  );
}
