"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  identityCreate,
  normalizeHandle,
} from "@/lib/chain-identity/identityOps";
import { joinReadiness } from "@/lib/chain-identity/joins";
import {
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import HandleGuidance from "./HandleGuidance";
import ChainActionStatus from "./ChainActionStatus";
import { chainErrorMessage, isCreateHandleRefusal } from "./chainErrorMessage";
import { useChainRuleVersion } from "./chainRuleVersion";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainSection,
} from "./chainIdentityUi";
import { shownBeforeHandOff, useChainAction } from "./useChainAction";
import { useChainClock } from "./useChainClock";

/**
 * From this rule version the chain refuses a handle at create: the identity
 * is created without one and claims one after, under the claim limits.
 */
const CREATE_THEN_CLAIM_FROM_RULE_VERSION = 8;

/** What the chain says about the handle typed into Create, in words. */
function createHandleHint(
  locale: SupportedLocale,
  normalized: string | null,
  availability: {
    readonly isError: boolean;
    readonly error: unknown;
    readonly data?:
      | {
          readonly handle: string;
          readonly available: boolean;
          readonly status: string;
        }
      | undefined;
  }
): string {
  if (normalized === null) {
    return t(locale, "chainIdentity.handle.invalid");
  }
  if (normalized === "") {
    return t(locale, "chainIdentity.handle.hint");
  }
  if (availability.isError) {
    return (
      chainErrorMessage(locale, availability.error) ??
      t(locale, "chainIdentity.error.generic")
    );
  }
  const answer = availability.data;
  if (answer?.handle !== normalized) {
    return t(locale, "chainIdentity.handle.hint");
  }
  if (answer.available) {
    return t(locale, "chainIdentity.handle.available");
  }
  return t(
    locale,
    answer.status === "reserved"
      ? "chainIdentity.handle.reserved"
      : "chainIdentity.handle.claimed"
  );
}

/**
 * IDENTITY_CREATE for a wallet with no identity; its own account pays. A
 * handle is offered with it only while the chain's rule version is known to
 * take one; otherwise the identity claims its handle after.
 */
export default function ChainIdentityCreate({
  wallet,
  config,
  rejoinWaitMs,
  needsFees = false,
  onChanged,
  onIncluded,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly needsFees?: boolean;
  /** The chain's wait before a wallet that left can create again; null: unknown. */
  readonly rejoinWaitMs: number | null;
  readonly onChanged: () => void;
  /**
   * Hears the create once a block holds it: this section goes as soon as
   * the identity reads at the head, so the page shows where it stands.
   */
  readonly onIncluded?: ((txId: Hex, final: boolean) => void) | undefined;
}) {
  const locale = useBrowserLocale();
  // A wallet that just left an identity waits before it can create one.
  const membership = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "membership", wallet.toLowerCase()],
    queryFn: ({ signal }) => chainGateway.getWalletMembership(wallet, signal),
    staleTime: 5_000,
  });
  const nowMs = useChainClock();
  const readiness = membership.data
    ? joinReadiness(membership.data, rejoinWaitMs, nowMs, null)
    : null;
  const waiting = readiness?.kind === "waiting" ? readiness : null;
  const [handle, setHandle] = useState("");
  const [handedOff, setHandedOff] = useState(false);
  const action = useChainAction(
    (draft, final) => {
      if (onIncluded) {
        setHandedOff(true);
        onIncluded(draft.txId, final);
      }
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  const ruleVersion = useChainRuleVersion();
  const handleAtCreate =
    ruleVersion !== null && ruleVersion < CREATE_THEN_CLAIM_FROM_RULE_VERSION;
  const wantedHandle = handleAtCreate ? handle : "";
  const normalized =
    wantedHandle.trim() === "" ? "" : normalizeHandle(wantedHandle);
  // A taken or reserved handle fails inside the transaction, fee paid, so
  // it is checked first.
  const availability = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "handle", normalized],
    queryFn: ({ signal }) =>
      chainGateway.getHandle(normalized as string, signal),
    enabled: normalized !== null && normalized !== "",
    staleTime: 5_000,
  });
  const wanted = normalized !== null && normalized !== "";
  const handleOk =
    !wanted ||
    (availability.data?.handle === normalized &&
      availability.data.available === true);
  const handleHint = createHandleHint(locale, normalized, availability);

  const start = () => {
    if (needsFees || normalized === null || !handleOk) {
      return;
    }
    // A new create shows its own steps here again.
    setHandedOff(false);
    void action.prepare(async () => {
      const operation = identityCreate(wallet, normalized, null);
      try {
        return {
          draft: await draftOperation(operation.request, operation.primaryType),
          signer: walletSigner(config, wallet),
          payer: "wallet",
        };
      } catch (error) {
        // Right at the switch the page may still offer a handle the chain
        // now refuses at create; say what to do instead of the bare code.
        if (isCreateHandleRefusal(error)) {
          throw new ChainOperationError(
            "rejected",
            error instanceof Error ? error.message : "",
            "CREATE_THEN_CLAIM"
          );
        }
        throw error;
      }
    });
  };

  return (
    <ChainSection
      id="chain-identity-create"
      heading={t(locale, "chainIdentity.create.heading")}
      body={t(locale, "chainIdentity.create.body")}
    >
      {handleAtCreate ? (
        <>
          <label
            htmlFor="chain-identity-create-handle"
            className={CHAIN_LABEL_CLASS}
          >
            {t(locale, "chainIdentity.create.handle")}
          </label>
          <input
            id="chain-identity-create-handle"
            className={`${CHAIN_INPUT_CLASS} sm:tw-max-w-xs`}
            value={handle}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            disabled={action.busy}
            aria-describedby="chain-identity-create-handle-hint"
            aria-invalid={normalized === null}
            onChange={(event) => setHandle(event.target.value)}
          />
          <p
            id="chain-identity-create-handle-hint"
            aria-live="polite"
            className={CHAIN_HINT_CLASS}
          >
            {handleHint}
          </p>
        </>
      ) : (
        <p className="tw-mb-0 tw-mt-0 tw-text-sm tw-text-iron-200">
          {t(locale, "chainIdentity.onboarding.start")}
        </p>
      )}
      <HandleGuidance />
      {needsFees && (
        <a
          href="#chain-identity-fees"
          className="tw-mt-3 tw-inline-flex tw-text-sm tw-text-iron-100 tw-underline"
        >
          {t(locale, "chainIdentity.onboarding.noFee")}
        </a>
      )}
      {waiting && (
        <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-200">
          {t(locale, "chainIdentity.create.waiting", {
            left: formatUtcDateTime(locale, waiting.leftMs),
            until: formatUtcDateTime(locale, waiting.untilMs),
          })}
        </p>
      )}
      <div className="tw-mt-4">
        <Button
          variant="primary"
          size="md"
          disabled={
            action.busy ||
            normalized === null ||
            needsFees ||
            !handleOk ||
            waiting !== null ||
            action.state.kind === "confirm"
          }
          onClick={start}
        >
          {t(locale, "chainIdentity.create.action")}
        </Button>
      </div>
      <ChainActionStatus
        state={shownBeforeHandOff(action.state, handedOff)}
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
      />
    </ChainSection>
  );
}
