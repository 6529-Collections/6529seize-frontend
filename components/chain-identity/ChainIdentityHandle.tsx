"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useDebounce } from "react-use";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatDecimalString } from "@/i18n/format";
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
import { chainErrorMessage } from "./chainErrorMessage";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainBusyText,
  ChainSection,
} from "./chainIdentityUi";
import { useChainAction } from "./useChainAction";

const STATUS_COPY: Record<string, MessageKey> = {
  free: "chainIdentity.handle.available",
  claimed: "chainIdentity.handle.claimed",
  reserved: "chainIdentity.handle.reserved",
  invalid: "chainIdentity.handle.invalid",
};

const DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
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
      date: formatDate(locale, claim.nextClaimAt, DATE_TIME),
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

const DECIMAL = /^\d+$/;

/**
 * How much more seasoned TDH a claim needs, from the same two numbers the
 * TDH line shows; null unless the identity is short of TDH and both read.
 */
function tdhShortfallCopy(
  locale: SupportedLocale,
  claim: ChainHandleClaim | null | undefined
): string | null {
  if (claim?.reason !== "tdh") {
    return null;
  }
  const min = claim.minTdh;
  const have = claim.seasonedTdh ?? "0";
  if (min === null || !DECIMAL.test(min) || !DECIMAL.test(have)) {
    return null;
  }
  const short = BigInt(min) - BigInt(have);
  return short > 0n
    ? t(locale, "chainIdentity.handle.shortBy", {
        short: formatDecimalString(locale, short.toString()),
      })
    : null;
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

/** The read of the debounced handle, as the hint and Claim need it. */
interface HandleRead {
  readonly isPending: boolean;
  readonly isFetching: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly data: HandleAnswer | undefined;
}

/** Where the typed handle stands: the chain's answer, or why there is none. */
interface TypedHandle {
  readonly invalid: boolean;
  readonly answer: HandleAnswer | undefined;
  /** The identity's own handle: never asked about, it is already theirs. */
  readonly isCurrent: boolean;
  /** The chain couldn't be asked about it, retries and all. */
  readonly readFailed: boolean;
  /** Why it couldn't be asked, while `readFailed`. */
  readonly readError: unknown;
  /** The chain hasn't answered for it yet, while it is asked. */
  readonly checking: boolean;
}

function typedHandleState(
  input: string,
  handle: string | null,
  currentHandle: string | null,
  read: HandleRead
): TypedHandle {
  const typedHandle = normalizeHandle(input);
  const invalid = input.trim() !== "" && typedHandle === null;
  const answer =
    read.data !== undefined && handle === typedHandle ? read.data : undefined;
  const isCurrent = typedHandle !== null && typedHandle === currentHandle;
  const readFailed =
    typedHandle !== null &&
    typedHandle === handle &&
    answer === undefined &&
    read.isError &&
    !read.isFetching;
  const checking =
    typedHandle !== null &&
    !isCurrent &&
    !readFailed &&
    answer === undefined &&
    (typedHandle !== handle || read.isPending || read.isFetching);
  return {
    invalid,
    answer,
    isCurrent,
    readFailed,
    readError: readFailed ? read.error : null,
    checking,
  };
}

/**
 * Whether Claim handle may start. An older gateway gives no `claimable`:
 * availability alone, as before. An answer cached from before a claim never
 * makes the own handle claimable again.
 */
const isClaimable = (typed: TypedHandle, shortHeld: boolean): boolean =>
  !typed.isCurrent &&
  typed.answer !== undefined &&
  (typed.answer.claimable ?? typed.answer.available) &&
  !shortHeld;

/** The hint under the field, which Claim handle names as its reason. */
function typedHandleHint(
  locale: SupportedLocale,
  typed: TypedHandle,
  emptyHint: MessageKey,
  shortHeld: boolean,
  explained: boolean
): string {
  if (typed.invalid) {
    return t(locale, "chainIdentity.handle.invalid");
  }
  if (typed.isCurrent) {
    return t(locale, "chainIdentity.handle.current");
  }
  if (typed.readFailed) {
    return (
      chainErrorMessage(locale, typed.readError) ??
      t(locale, "chainIdentity.error.generic")
    );
  }
  if (typed.checking) {
    return t(locale, "chainIdentity.handle.checking");
  }
  if (typed.answer === undefined) {
    // Only an empty field gets here: say what to type.
    return t(locale, emptyHint);
  }
  return answerCopy(locale, typed.answer, shortHeld, explained);
}

/**
 * HANDLE_CLAIM: take a free handle. From gateway 0.30 the chain also says
 * whether this identity may claim it now (short handles, one claim per 30
 * days, enough seasoned TDH), and Claim waits for that; an older gateway
 * answers availability alone.
 */
export default function ChainIdentityHandle({
  wallet,
  config,
  principalId,
  currentHandle,
  claim,
  onChanged,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly principalId: Hex;
  readonly currentHandle: string | null;
  /** The identity's own read of whether it may claim; null: not given. */
  readonly claim: ChainHandleClaim | null;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const [input, setInput] = useState("");
  const [debounced, setDebounced] = useState("");
  useDebounce(() => setDebounced(input), 400, [input]);
  const action = useChainAction(() => {
    setInput("");
    onChanged();
  });
  const handle = normalizeHandle(debounced);
  const availability = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "handle", handle, principalId],
    queryFn: ({ signal }) =>
      chainGateway.getHandle(handle as string, signal, principalId),
    enabled: handle !== null && handle !== currentHandle,
    staleTime: 5_000,
  });
  const typed = typedHandleState(input, handle, currentHandle, availability);
  const shortNamesClosed = claim?.shortNamesOpen === false;
  const shortHeld =
    shortNamesClosed && handle !== null && isShortHandle(handle);
  const claimable = isClaimable(typed, shortHeld);
  const defaultHint: MessageKey = shortNamesClosed
    ? "chainIdentity.handle.hintLong"
    : "chainIdentity.handle.hint";
  const blocked = claimBlockedCopy(locale, claim);
  const shortfall = tdhShortfallCopy(locale, claim);
  const { invalid, checking } = typed;
  const hint = typedHandleHint(
    locale,
    typed,
    defaultHint,
    shortHeld,
    blocked !== null
  );
  // What Claim handle's state rests on: the section's reason, then the hint.
  const describedBy =
    blocked === null
      ? "chain-identity-handle-hint"
      : "chain-identity-handle-reason chain-identity-handle-hint";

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
    <ChainSection
      id="chain-identity-handle"
      heading={t(locale, "chainIdentity.handle.heading")}
      body={t(
        locale,
        currentHandle === null
          ? "chainIdentity.handle.bodyNone"
          : "chainIdentity.handle.body"
      )}
    >
      {blocked !== null && (
        <p
          id="chain-identity-handle-reason"
          className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-200"
        >
          <span>{blocked}</span>
          {shortfall !== null && (
            <>
              {" "}
              <span>{shortfall}</span>
            </>
          )}
        </p>
      )}
      <label
        htmlFor="chain-identity-handle-input"
        className={CHAIN_LABEL_CLASS}
      >
        {t(locale, "chainIdentity.handle.label")}
      </label>
      <div className="tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center">
        <input
          id="chain-identity-handle-input"
          className={`${CHAIN_INPUT_CLASS} sm:tw-max-w-xs`}
          value={input}
          autoComplete="off"
          spellCheck={false}
          maxLength={15}
          disabled={action.busy}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button
          variant="primary"
          size="md"
          disabled={
            !claimable || action.busy || action.state.kind === "confirm"
          }
          aria-describedby={describedBy}
          onClick={start}
        >
          {t(locale, "chainIdentity.handle.action")}
        </Button>
      </div>
      <p
        id="chain-identity-handle-hint"
        aria-live="polite"
        className={CHAIN_HINT_CLASS}
      >
        {checking ? <ChainBusyText text={hint} /> : hint}
      </p>
      <ChainActionStatus
        state={action.state}
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
      />
    </ChainSection>
  );
}
