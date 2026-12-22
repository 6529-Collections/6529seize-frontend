"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useDebounce } from "react-use";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  chainGateway,
  type ChainHandleClaim,
} from "@/lib/chain-identity/gateway";
import { handleClaim, normalizeHandle } from "@/lib/chain-identity/identityOps";
import { draftOperation } from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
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

/**
 * Why the identity can't claim any handle now: its 30-day wait or too little
 * seasoned TDH. Null when it can, or when the gateway doesn't say.
 */
function claimBlockedCopy(
  locale: SupportedLocale,
  claim: ChainHandleClaim | null | undefined
): string | null {
  if (claim?.reason === "wait" && claim.nextClaimAt !== null) {
    return t(locale, "chainIdentity.handle.wait", {
      date: formatUtcDateTime(locale, claim.nextClaimAt),
    });
  }
  if (claim?.reason === "tdh") {
    return t(locale, "chainIdentity.handle.tdhLow", {
      min: formatDecimalString(locale, claim.minTdh),
      have: formatDecimalString(locale, claim.seasonedTdh ?? "0"),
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
  explained: boolean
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
  const blocked = claimBlockedCopy(locale, claim);
  if (answer.claimable === false) {
    return blocked === null || explained
      ? t(locale, "chainIdentity.handle.availableNotYet")
      : blocked;
  }
  if (claim?.reason === "tdh_unchecked") {
    return t(locale, "chainIdentity.handle.availableTdhLater", {
      min: formatDecimalString(locale, claim.minTdh),
    });
  }
  return t(locale, "chainIdentity.handle.available");
}

/**
 * HANDLE_CLAIM: take a free handle. From gateway 0.30 the chain also says
 * whether this identity may claim it now (short handles, one claim per 30
 * days, enough seasoned TDH), and Claim waits for that; an older gateway
 * answers availability alone.
 */
export default function ChainIdentityHandle(props: HandleEditorProps) {
  // A prepared fee confirmation belongs to the wallet that will sign it.
  return (
    <HandleEditor key={`${props.wallet}:${props.principalId}`} {...props} />
  );
}

interface HandleEditorProps {
  readonly closeButton?: ReactNode;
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
  closeButton,
}: HandleEditorProps) {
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
  const handle = normalizeHandle(debounced);
  const availability = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "handle", handle, principalId],
    queryFn: ({ signal }) =>
      chainGateway.getHandle(handle as string, signal, principalId),
    enabled: handle !== null && handle !== currentHandle,
    staleTime: 5_000,
  });
  const typed = input.trim() !== "";
  const invalid = typed && normalizeHandle(input) === null;
  const shortNamesClosed = claim?.shortNamesOpen === false;
  const answer =
    availability.data !== undefined && handle === normalizeHandle(input)
      ? availability.data
      : undefined;
  const shortHeld =
    shortNamesClosed && handle !== null && isShortHandle(handle);
  // An older gateway gives no `claimable`: availability alone, as before.
  const claimable =
    answer !== undefined &&
    (answer.claimable ?? answer.available) &&
    !shortHeld;
  const defaultHint: MessageKey = shortNamesClosed
    ? "chainIdentity.handle.hintLong"
    : "chainIdentity.handle.hint";
  const blocked = claimBlockedCopy(locale, claim);
  let hint: string;
  if (invalid) {
    hint = t(locale, "chainIdentity.handle.invalid");
  } else if (answer === undefined) {
    hint = t(locale, defaultHint);
  } else {
    hint = answerCopy(locale, answer, shortHeld, blocked !== null);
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
      closeButton={closeButton}
    >
      <div className={ROW_FIRST}>
        <p className={HELP}>
          {t(
            locale,
            currentHandle === null
              ? "chainIdentity.handle.bodyNone"
              : "chainIdentity.handle.body"
          )}
        </p>
        <div className="tw-min-w-0">
          {blocked !== null && (
            <p
              id="chain-identity-handle-reason"
              className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-200"
            >
              {blocked}
            </p>
          )}
          <label htmlFor="chain-identity-handle-input" className={LABEL}>
            {t(locale, "chainIdentity.handle.label")}
          </label>
          <div className="tw-flex tw-flex-col tw-gap-3 @lg/own:tw-flex-row @lg/own:tw-items-center">
            <input
              id="chain-identity-handle-input"
              className={`${INPUT} @lg/own:tw-max-w-sm`}
              value={input}
              autoComplete="off"
              spellCheck={false}
              maxLength={15}
              disabled={action.busy}
              aria-invalid={invalid}
              aria-describedby={
                blocked === null
                  ? "chain-identity-handle-hint"
                  : "chain-identity-handle-reason chain-identity-handle-hint"
              }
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
            {hint}
          </p>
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
