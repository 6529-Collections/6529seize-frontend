"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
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
import ChainActionStatus from "./ChainActionStatus";
import { chainErrorMessage, isCreateHandleRefusal } from "./chainErrorMessage";
import { useChainRuleVersion } from "./chainRuleVersion";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainBusyText,
  ChainSection,
  shortHex,
} from "./chainIdentityUi";
import { useChainAction } from "./useChainAction";
import { useChainClock } from "./useChainClock";

const DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

/**
 * From this rule version the chain refuses a handle at create: the identity
 * is created without one and claims one after, under the claim limits.
 */
const CREATE_THEN_CLAIM_FROM_RULE_VERSION = 8;

/**
 * What the chain says about the handle typed into Create, in words, and
 * whether it is still being asked (the hint then shows a spinner).
 */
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
): { readonly text: string; readonly checking: boolean } {
  const said = (text: string) => ({ text, checking: false });
  if (normalized === null) {
    return said(t(locale, "chainIdentity.handle.invalid"));
  }
  // The field is optional here, so its empty hint only gives the format.
  if (normalized === "") {
    return said(t(locale, "chainIdentity.create.handleHint"));
  }
  if (availability.isError) {
    return said(
      chainErrorMessage(locale, availability.error) ??
        t(locale, "chainIdentity.error.generic")
    );
  }
  const answer = availability.data;
  if (answer?.handle !== normalized) {
    return { text: t(locale, "chainIdentity.handle.checking"), checking: true };
  }
  if (answer.available) {
    return said(t(locale, "chainIdentity.handle.available"));
  }
  return said(
    t(
      locale,
      answer.status === "reserved"
        ? "chainIdentity.handle.reserved"
        : "chainIdentity.handle.claimed"
    )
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
  onChanged,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  /** The chain's wait before a wallet that left can create again; null: unknown. */
  readonly rejoinWaitMs: number | null;
  readonly onChanged: () => void;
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
  const action = useChainAction(onChanged);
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
  // The one reason Create is off, if any: the rejoin wait, then the handle.
  let createReasonId: string | undefined;
  if (waiting !== null) {
    createReasonId = "chain-identity-create-waiting";
  } else if (normalized === null || !handleOk) {
    createReasonId = "chain-identity-create-handle-hint";
  }

  const start = () => {
    if (normalized === null || !handleOk) {
      return;
    }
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
      body={t(locale, "chainIdentity.create.body", {
        wallet: shortHex(wallet),
      })}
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
            maxLength={15}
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
            {handleHint.checking ? (
              <ChainBusyText text={handleHint.text} />
            ) : (
              handleHint.text
            )}
          </p>
        </>
      ) : (
        <p className="tw-mb-0 tw-mt-0 tw-text-sm tw-text-iron-200">
          {t(locale, "chainIdentity.create.handleLater")}
        </p>
      )}
      {waiting && (
        <p
          id="chain-identity-create-waiting"
          className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-200"
        >
          {t(locale, "chainIdentity.create.waiting", {
            left: formatDate(locale, waiting.leftMs, DATE_TIME),
            until: formatDate(locale, waiting.untilMs, DATE_TIME),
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
            !handleOk ||
            waiting !== null ||
            action.state.kind === "confirm"
          }
          aria-describedby={createReasonId}
          onClick={start}
        >
          {t(locale, "chainIdentity.create.action")}
        </Button>
      </div>
      <ChainActionStatus
        state={action.state}
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
      />
    </ChainSection>
  );
}
