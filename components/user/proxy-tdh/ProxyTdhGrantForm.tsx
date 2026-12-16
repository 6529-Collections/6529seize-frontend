"use client";

import { useQuery } from "@tanstack/react-query";
import { formatInteger } from "@/i18n/format";
import { useRef, useCallback, useId, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
} from "@/components/chain-identity/chainIdentityUi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import {
  checkAmount,
  checkUntil,
  checkScope,
  checkObject,
  checkRecipient,
  grantLimitText,
  prepareGrant,
  type Until,
} from "./grantFormChecks";
import {
  readGrantFacts,
  readRecipient,
  readScopeObject,
} from "@/lib/chain-ptdh/grantReads";
import {
  PTDH_SCOPE_KINDS_FIRST,
  PTDH_SCOPE_KINDS_MORE,
  dateOfDay,
  objectRefOf,
  recipientOf,
  scopeKindNamesObject,
  type PtdhScopeKind,
} from "@/lib/chain-ptdh/grantRules";
import { ptdhSignStop, readPtdhSigning } from "@/lib/chain-ptdh/signRules";
import { dayText } from "@/lib/chain-ptdh/words";
import { signStopText } from "@/lib/chain-ptdh/writeWords";
import type { ProxyTdhWrite } from "./useProxyTdhWrite";

/** The end dates offered as one choice, as the validator app offers them. */
const QUICK_DAYS = [7, 30, 90] as const;
const DEFAULT_DAYS = 30;
const TYPING_MS = 400;
const GRANT_TARGET = { op: "PTDH_GRANT", key: "grant" } as const;
const lower = (value: string): string => value.toLowerCase();

/**
 * Grant proxy TDH: to one identity or wallet, for one kind of use, an
 * amount and an end date. Each part is checked against the 6529 Network
 * before the wallet is asked to sign, as the validator app checks it, and
 * the page says what the grant does before it is signed.
 */
export default function ProxyTdhGrantForm({
  locale,
  principalId,
  wallet,
  write,
  onClose,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  /** The connected wallet of the identity, which signs. */
  readonly wallet: Hex;
  readonly write: ProxyTdhWrite;
  readonly onClose: () => void;
}) {
  const formId = useId();
  const [toText, setToText] = useState("");
  const [kind, setKind] = useState<PtdhScopeKind | null>(null);
  const [more, setMore] = useState(false);
  const firstExtra = useCallback(
    (input: HTMLInputElement | null) => input?.focus(),
    []
  );
  const recipientInput = useRef<HTMLInputElement>(null);

  const [objectText, setObjectText] = useState("");
  const [amountText, setAmountText] = useState("");
  const [until, setUntil] = useState<Until>({
    kind: "days",
    days: DEFAULT_DAYS,
  });

  const {
    facts,
    signing,
    signStop,
    named,
    recipient,
    objectKind,
    ref,
    object,
  } = useGrantReads(principalId, wallet, toText, kind, objectText);
  if (facts.isPending) {
    return (
      <Panel locale={locale} onClose={onClose} closeDisabled={write.locked}>
        <p className="tw-m-0 tw-text-sm tw-text-iron-400" role="status">
          {t(locale, "proxyTdh.grant.loading")}
        </p>
      </Panel>
    );
  }
  if (facts.isError) {
    return (
      <Panel locale={locale} onClose={onClose} closeDisabled={write.locked}>
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.readError")}
        </p>
      </Panel>
    );
  }
  const known = facts.data;
  if (known.tdh === null || known.tdh < 1n) {
    return (
      <Panel locale={locale} onClose={onClose} closeDisabled={write.locked}>
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.noTdh")}
        </p>
      </Panel>
    );
  }
  if (known.tdhDay === null) {
    return (
      <Panel locale={locale} onClose={onClose} closeDisabled={write.locked}>
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.noDay")}
        </p>
      </Panel>
    );
  }
  const cap = known.tdh;
  const tdhDay = known.tdhDay;

  const { holder, read, toNote } = checkRecipient(
    locale,
    named,
    recipient,
    known
  );
  const { objectId, objectNote } = checkObject(
    locale,
    objectKind,
    objectText,
    ref,
    object
  );
  const { scope, room, tooMany } = checkScope(kind, objectId, known, cap);
  const { amountValue, amountNote } = checkAmount(locale, amountText, room);
  const { range, endDay, untilNote } = checkUntil(locale, until, tdhDay);
  const ready =
    holder !== null &&
    scope !== null &&
    tooMany === null &&
    amountValue !== null &&
    endDay !== null &&
    signing.data !== undefined &&
    signStop === null &&
    !write.locked;

  const submit = () => {
    if (!ready || named === null || named.kind === "invalid") {
      return;
    }
    const chosen = {
      scope,
      amount: amountValue,
      endDay,
      holder,
      principalId,
      named,
      objectKind,
      ref,
      objectId,
    };
    write.start(GRANT_TARGET, (signer) => prepareGrant(locale, signer, chosen));
  };

  const kinds = more
    ? [...PTDH_SCOPE_KINDS_FIRST, ...PTDH_SCOPE_KINDS_MORE]
    : PTDH_SCOPE_KINDS_FIRST;
  const ids = {
    to: `${formId}-to`,
    toNote: `${formId}-to-note`,
    object: `${formId}-object`,
    objectNote: `${formId}-object-note`,
    amount: `${formId}-amount`,
    amountNote: `${formId}-amount-note`,
    date: `${formId}-date`,
    dateNote: `${formId}-date-note`,
  };

  return (
    <Panel locale={locale} onClose={onClose} closeDisabled={write.locked}>
      {signStop !== null && (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-200">
          {signStopText(locale, "PTDH_GRANT", signStop)}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <fieldset
          disabled={write.locked}
          className="tw-m-0 tw-min-w-0 tw-space-y-4 tw-border-0 tw-p-0"
        >
          <div>
            <label htmlFor={ids.to} className={CHAIN_LABEL_CLASS}>
              {t(locale, "proxyTdh.grant.to")}
            </label>
            <input
              ref={recipientInput}
              id={ids.to}
              className={CHAIN_INPUT_CLASS}
              value={toText}
              placeholder={t(locale, "proxyTdh.grant.toPlaceholder")}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={toNote === null ? undefined : ids.toNote}
              onChange={(event) => setToText(event.target.value)}
            />
            <p id={ids.toNote} className={CHAIN_HINT_CLASS} aria-live="polite">
              {toNote}
            </p>
            {read?.instead !== undefined && (
              <button
                type="button"
                className="tw-mt-1.5 tw-min-h-6 tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-medium tw-text-primary-400 hover:tw-text-primary-300"
                onClick={() => {
                  setToText(read.instead ?? "");
                  recipientInput.current?.focus();
                }}
              >
                {t(locale, "proxyTdh.grant.toInstead", { name: read.instead })}
              </button>
            )}
          </div>

          <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
            <legend className={CHAIN_LABEL_CLASS}>
              {t(locale, "proxyTdh.grant.for")}
            </legend>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {kinds.map((choice) => (
                <label
                  key={choice}
                  className="tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-200"
                >
                  <input
                    type="radio"
                    name={`${formId}-kind`}
                    value={choice}
                    ref={
                      choice === PTDH_SCOPE_KINDS_MORE[0]
                        ? firstExtra
                        : undefined
                    }
                    checked={kind === choice}
                    onChange={() => setKind(choice)}
                  />
                  {t(locale, `proxyTdh.grant.kind.${choice}`)}
                </label>
              ))}
            </div>
            {!more && (
              <button
                type="button"
                className="tw-mt-2 tw-min-h-6 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-medium tw-text-primary-400 hover:tw-text-primary-300"
                onClick={() => setMore(true)}
              >
                {t(locale, "proxyTdh.grant.more")}
              </button>
            )}
            {objectKind !== null && (
              <div className="tw-mt-3">
                <label htmlFor={ids.object} className={CHAIN_LABEL_CLASS}>
                  {t(
                    locale,
                    objectKind === "wave"
                      ? "proxyTdh.grant.wave"
                      : "proxyTdh.grant.decision"
                  )}
                </label>
                <input
                  id={ids.object}
                  className={CHAIN_INPUT_CLASS}
                  value={objectText}
                  placeholder={t(
                    locale,
                    objectKind === "wave"
                      ? "proxyTdh.grant.wavePlaceholder"
                      : "proxyTdh.grant.decisionPlaceholder"
                  )}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={
                    objectNote === null ? undefined : ids.objectNote
                  }
                  onChange={(event) => setObjectText(event.target.value)}
                />
                <p
                  id={ids.objectNote}
                  className={CHAIN_HINT_CLASS}
                  aria-live="polite"
                >
                  {objectNote}
                </p>
              </div>
            )}
            {kind === "everything" && (
              <div
                role="note"
                className="tw-mt-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-500/40 tw-bg-amber-500/10 tw-p-3"
              >
                <p className="tw-m-0 tw-text-sm tw-font-semibold tw-text-amber-200">
                  {t(locale, "proxyTdh.grant.everythingHeading")}
                </p>
                <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-amber-100">
                  {t(locale, "proxyTdh.grant.everythingBody")}
                </p>
              </div>
            )}
            {tooMany !== null && (
              <p
                role="alert"
                className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-error"
              >
                {t(
                  locale,
                  tooMany.kind === "grants"
                    ? "proxyTdh.grant.tooManyGrants"
                    : "proxyTdh.grant.tooManyNarrow",
                  {
                    have: formatInteger(locale, tooMany.have),
                    most: formatInteger(locale, tooMany.most),
                  }
                )}
              </p>
            )}
          </fieldset>

          <div>
            <label htmlFor={ids.amount} className={CHAIN_LABEL_CLASS}>
              {t(locale, "proxyTdh.grant.amount")}
            </label>
            <input
              id={ids.amount}
              className={CHAIN_INPUT_CLASS}
              value={amountText}
              inputMode="numeric"
              autoComplete="off"
              aria-describedby={ids.amountNote}
              aria-invalid={amountNote !== null}
              onChange={(event) => setAmountText(event.target.value)}
            />
            <p id={ids.amountNote} className={CHAIN_HINT_CLASS}>
              {amountNote ?? grantLimitText(locale, cap, room)}
            </p>
          </div>

          <fieldset className="tw-m-0 tw-border-0 tw-p-0">
            <legend className={CHAIN_LABEL_CLASS}>
              {t(locale, "proxyTdh.grant.until")}
            </legend>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {QUICK_DAYS.map((days) => (
                <label
                  key={days}
                  className="tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-200"
                >
                  <input
                    type="radio"
                    name={`${formId}-until`}
                    checked={until.kind === "days" && until.days === days}
                    onChange={() => setUntil({ kind: "days", days })}
                  />
                  {t(locale, "proxyTdh.grant.days", { days })}
                </label>
              ))}
              <label className="tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-200">
                <input
                  type="radio"
                  name={`${formId}-until`}
                  checked={until.kind === "date"}
                  onChange={() =>
                    setUntil({
                      kind: "date",
                      text: dateOfDay(endDay ?? tdhDay + DEFAULT_DAYS),
                    })
                  }
                />
                {t(locale, "proxyTdh.grant.aDate")}
              </label>
            </div>
            {until.kind === "date" && (
              <div className="tw-mt-3">
                <label htmlFor={ids.date} className={CHAIN_LABEL_CLASS}>
                  {t(locale, "proxyTdh.grant.untilDate")}
                </label>
                <input
                  id={ids.date}
                  type="date"
                  className={CHAIN_INPUT_CLASS}
                  value={until.text}
                  min={dateOfDay(range.least)}
                  max={dateOfDay(range.most)}
                  aria-describedby={ids.dateNote}
                  aria-invalid={untilNote !== null}
                  onChange={(event) =>
                    setUntil({ kind: "date", text: event.target.value })
                  }
                />
              </div>
            )}
            <p id={ids.dateNote} className={CHAIN_HINT_CLASS}>
              {untilNote ??
                (endDay === null
                  ? null
                  : t(locale, "proxyTdh.grant.endsOn", {
                      date: dayText(locale, endDay),
                    }))}{" "}
              {t(locale, "proxyTdh.grant.range", {
                least: dayText(locale, range.least),
                most: dayText(locale, range.most),
              })}
            </p>
          </fieldset>

          <p id={formId + "-requirements"} className={CHAIN_HINT_CLASS}>
            {t(locale, "proxyTdh.grant.requirements")}
          </p>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            aria-describedby={formId + "-requirements"}
            disabled={!ready}
          >
            {t(locale, "proxyTdh.grant.submit")}
          </Button>
        </fieldset>
      </form>
    </Panel>
  );
}

function Panel({
  locale,
  onClose,
  closeDisabled = false,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly onClose: () => void;
  /** While its change is on its way, the form stays open to show it. */
  readonly closeDisabled?: boolean;
  readonly children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="tw-space-y-3 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-950/60 tw-p-4 sm:tw-p-5"
      data-testid="proxy-tdh-grant-form"
    >
      <div className="tw-flex tw-items-start tw-justify-between tw-gap-3">
        <div>
          <h3
            id={headingId}
            tabIndex={-1}
            className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
          >
            {t(locale, "proxyTdh.grant.heading")}
          </h3>
          <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-iron-300">
            {t(locale, "proxyTdh.grant.intro")}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={closeDisabled}
          onClick={onClose}
        >
          {t(locale, "proxyTdh.grant.close")}
        </Button>
      </div>
      {children}
    </section>
  );
}

function useGrantReads(
  principalId: Hex,
  wallet: Hex,
  toText: string,
  kind: PtdhScopeKind | null,
  objectText: string
) {
  const facts = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "grant", lower(principalId)],
    queryFn: ({ signal }) => readGrantFacts(principalId, signal),
  });
  const signing = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "signing", lower(principalId), wallet],
    queryFn: ({ signal }) => readPtdhSigning(principalId, wallet, signal),
  });
  const signStop =
    signing.data === undefined
      ? null
      : ptdhSignStop("PTDH_GRANT", signing.data, wallet);

  const settledTo = useDebouncedValue(toText, TYPING_MS);
  const named = settledTo === toText ? recipientOf(settledTo) : null;
  const recipient = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "recipient", named],
    queryFn: ({ signal }) =>
      named === null || named.kind === "invalid"
        ? null
        : readRecipient(named, signal),
    enabled: named !== null && named.kind !== "invalid",
  });

  const objectKind = scopeKindNamesObject(kind) ? kind : null;
  const settledObject = useDebouncedValue(objectText, TYPING_MS);
  const ref = settledObject === objectText ? objectRefOf(settledObject) : null;
  const object = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "object", objectKind, ref],
    queryFn: ({ signal }) =>
      objectKind === null || ref === null
        ? null
        : readScopeObject(objectKind, ref, signal),
    enabled: objectKind !== null && ref !== null,
  });

  return {
    facts,
    signing,
    signStop,
    named,
    recipient,
    objectKind,
    ref,
    object,
  };
}
