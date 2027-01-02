"use client";

import { XMarkIcon } from "@heroicons/react/24/outline";
import { displayHandle } from "@/helpers/chainHandle";
import { useQuery } from "@tanstack/react-query";
import { formatInteger } from "@/i18n/format";
import { useRef, useId, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import {
  WRAP_BUTTON,
  CARD,
  CHIP,
  HEADING,
  HELP,
  INPUT,
  LABEL,
  LINE,
} from "@/components/user/proxy/proxyStyles";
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
  type ProfileRecipient,
  type Until,
} from "./grantFormChecks";
import {
  readGrantFacts,
  readRecipient,
  readScopeObject,
} from "@/lib/chain-ptdh/grantReads";
import {
  PTDH_SCOPE_KINDS,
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

const ROW =
  "tw-grid tw-grid-cols-1 tw-gap-x-12 tw-gap-y-2.5 tw-px-5 @3xl/proxy:tw-grid-cols-[minmax(0,19rem)_minmax(0,1fr)]";
const DIVIDED_ROW = `${ROW} ${LINE} tw-py-6`;
const TITLE = "tw-m-0 tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-100";
const PROFILE_INPUT =
  "tw-h-11 tw-w-full tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.07] tw-border-b-iron-500/75 tw-bg-black/25 tw-px-3 tw-text-base tw-text-iron-100 placeholder:tw-text-iron-500 hover:tw-border-white/[0.14] hover:tw-border-b-iron-500 contrast-more:tw-border-iron-500 contrast-more:hover:tw-border-iron-400 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 @lg/proxy:tw-h-10 @lg/proxy:tw-max-w-md @lg/proxy:tw-text-sm";
const PROFILE_GRANT = {
  input: PROFILE_INPUT,
  date: `${PROFILE_INPUT} [color-scheme:dark]`,
  inputLabel: `${TITLE} @3xl/proxy:tw-pt-2.5`,
  chip: `${CHIP} has-[:checked]:hover:tw-text-iron-950`,
  submit:
    "!tw-h-auto tw-min-h-11 tw-max-w-full !tw-whitespace-normal tw-py-1 [overflow-wrap:anywhere] @lg/proxy:tw-min-h-10",
  submitSize: "md",
} as const;
const DEFAULT_GRANT = {
  input: INPUT,
  date: `${INPUT} sm:tw-max-w-xs`,
  inputLabel: `${TITLE} @3xl/proxy:tw-pt-3`,
  chip: CHIP,
  submit: WRAP_BUTTON,
  submitSize: "sm",
} as const;
const STOP =
  "tw-m-0 tw-px-5 tw-pb-6 tw-pt-5 tw-text-sm tw-leading-5 tw-text-iron-300";

/**
 * Grant proxy TDH: to one identity or wallet, for one kind of use, an
 * amount and an end date. Each part is checked against the 6529 Network
 * before the wallet is asked to sign, as the validator app checks it, and
 * the page says what the grant does before it is signed.
 */
export default function ProxyTdhGrantForm({
  isProfile,
  inSheet,
  review,
  locale,
  principalId,
  wallet,
  write,
  profileRecipient,
  onClose,
}: {
  readonly isProfile: boolean;
  readonly inSheet: boolean;
  readonly review?: ReactNode;
  readonly profileRecipient?: ProfileRecipient | undefined;
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  /** The connected wallet of the identity, which signs. */
  readonly wallet: Hex;
  readonly write: ProxyTdhWrite;
  readonly onClose: () => void;
}) {
  const formId = useId();
  const [toText, setToText] = useState(
    profileRecipient ? displayHandle(profileRecipient.handle) : ""
  );
  const [kind, setKind] = useState<PtdhScopeKind | null>(null);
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
  const panelProps = {
    inSheet,
    locale,
    onClose,
    closeDisabled: write.locked,
    review,
  };
  if (facts.isPending) {
    return (
      <Panel {...panelProps}>
        <p className={STOP} role="status">
          {t(locale, "proxyTdh.grant.loading")}
        </p>
      </Panel>
    );
  }
  if (facts.isError) {
    return (
      <Panel {...panelProps}>
        <p role="alert" className={STOP}>
          {t(locale, "proxyTdh.grant.readError")}
        </p>
      </Panel>
    );
  }
  const known = facts.data;
  if (known.tdh === null || known.tdh < 1n) {
    return (
      <Panel {...panelProps}>
        <p className={STOP}>{t(locale, "proxyTdh.grant.noTdh")}</p>
      </Panel>
    );
  }
  if (known.tdhDay === null) {
    return (
      <Panel {...panelProps}>
        <p className={STOP}>{t(locale, "proxyTdh.grant.noDay")}</p>
      </Panel>
    );
  }
  const cap = known.tdh;
  const tdhDay = known.tdhDay;

  const { holder, read, toNote } = checkRecipient(
    locale,
    named,
    recipient,
    known,
    profileRecipient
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
      profileRecipient,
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

  const styles = isProfile ? PROFILE_GRANT : DEFAULT_GRANT;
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
    <Panel {...panelProps}>
      {signStop !== null && (
        <p role="alert" className={STOP}>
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
          className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
        >
          <div className={`${ROW} tw-pb-6 tw-pt-5`}>
            <label htmlFor={ids.to} className={styles.inputLabel}>
              {t(locale, "proxyTdh.grant.to")}
            </label>
            <div className="tw-min-w-0">
              <input
                ref={recipientInput}
                id={ids.to}
                className={styles.input}
                value={toText}
                readOnly={profileRecipient !== undefined}
                placeholder={t(locale, "proxyTdh.grant.toPlaceholder")}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={toNote === null ? undefined : ids.toNote}
                onChange={(event) => setToText(event.target.value)}
              />
              <p
                id={ids.toNote}
                className={`${HELP} tw-mt-2`}
                aria-live="polite"
              >
                {toNote}
              </p>
              {!profileRecipient && read?.instead !== undefined && (
                <button
                  type="button"
                  className="tw-mt-1.5 tw-min-h-6 tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-medium tw-text-primary-400 hover:tw-text-primary-300"
                  onClick={() => {
                    setToText(read.instead ?? "");
                    recipientInput.current?.focus();
                  }}
                >
                  {t(locale, "proxyTdh.grant.toInstead", {
                    name: read.instead,
                  })}
                </button>
              )}
            </div>
          </div>
          <div className={DIVIDED_ROW}>
            <p id={formId + "-for"} className={`${TITLE} @3xl/proxy:tw-pt-2`}>
              {t(locale, "proxyTdh.grant.for")}
            </p>
            <div className="tw-min-w-0">
              <div
                role="radiogroup"
                aria-labelledby={formId + "-for"}
                className="tw-flex tw-flex-wrap tw-gap-2"
              >
                {PTDH_SCOPE_KINDS.map((choice) => (
                  <label key={choice} className={styles.chip}>
                    <input
                      type="radio"
                      className="tw-sr-only"
                      name={`${formId}-kind`}
                      value={choice}
                      checked={kind === choice}
                      aria-describedby={
                        choice === "everything" && kind === choice
                          ? formId + "-everything"
                          : undefined
                      }
                      onChange={() => setKind(choice)}
                    />
                    {t(locale, `proxyTdh.grant.kind.${choice}`)}
                  </label>
                ))}
              </div>
              {objectKind !== null && (
                <div className="tw-mt-5">
                  <label htmlFor={ids.object} className={LABEL}>
                    {t(
                      locale,
                      objectKind === "wave"
                        ? "proxyTdh.grant.wave"
                        : "proxyTdh.grant.decision"
                    )}
                  </label>
                  <input
                    id={ids.object}
                    className={styles.input}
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
                    className={`${HELP} tw-mt-2`}
                    aria-live="polite"
                  >
                    {objectNote}
                  </p>
                </div>
              )}
              {kind === "everything" && (
                <div
                  role="note"
                  id={formId + "-everything"}
                  className="tw-mt-4 tw-rounded-lg tw-bg-amber-400/[0.07] tw-p-4"
                >
                  <p className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-5 tw-text-amber-200">
                    {t(locale, "proxyTdh.grant.everythingHeading")}
                  </p>
                  <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-300">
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
            </div>
          </div>

          <div className={DIVIDED_ROW}>
            <label htmlFor={ids.amount} className={styles.inputLabel}>
              {t(locale, "proxyTdh.grant.amount")}
            </label>
            <div className="tw-min-w-0">
              <input
                id={ids.amount}
                className={styles.input}
                value={amountText}
                inputMode="numeric"
                autoComplete="off"
                aria-describedby={ids.amountNote}
                aria-invalid={amountNote !== null}
                onChange={(event) => setAmountText(event.target.value)}
              />
              <p id={ids.amountNote} className={`${HELP} tw-mt-2`}>
                {amountNote ?? grantLimitText(locale, cap, room)}
              </p>
            </div>
          </div>
          <div className={DIVIDED_ROW}>
            <p id={formId + "-until"} className={`${TITLE} @3xl/proxy:tw-pt-2`}>
              {t(locale, "proxyTdh.grant.until")}
            </p>
            <div className="tw-min-w-0">
              <div
                role="radiogroup"
                aria-labelledby={formId + "-until"}
                className="tw-flex tw-flex-wrap tw-gap-2"
              >
                {QUICK_DAYS.map((days) => (
                  <label key={days} className={styles.chip}>
                    <input
                      type="radio"
                      className="tw-sr-only"
                      name={`${formId}-until`}
                      checked={until.kind === "days" && until.days === days}
                      onChange={() => setUntil({ kind: "days", days })}
                    />
                    {t(locale, "proxyTdh.grant.days", { days })}
                  </label>
                ))}
                <label className={styles.chip}>
                  <input
                    type="radio"
                    className="tw-sr-only"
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
                <div className="tw-mt-5">
                  <label htmlFor={ids.date} className={LABEL}>
                    {t(locale, "proxyTdh.grant.untilDate")}
                  </label>
                  <input
                    id={ids.date}
                    type="date"
                    className={styles.date}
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
              <p id={ids.dateNote} className={`${HELP} tw-mt-3`}>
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
            </div>
          </div>

          <div
            className={`${LINE} tw-grid tw-grid-cols-1 tw-gap-x-12 tw-gap-y-4 tw-px-5 tw-py-6 @3xl/proxy:tw-grid-cols-[minmax(0,19rem)_minmax(0,1fr)]`}
          >
            <p id={formId + "-requirements"} className={HELP}>
              {t(locale, "proxyTdh.grant.requirements")}
            </p>
            <div className="tw-min-w-0">
              <Button
                className={styles.submit}
                type="submit"
                variant="primary"
                size={styles.submitSize}
                aria-describedby={formId + "-requirements"}
                disabled={!ready}
              >
                {t(locale, "proxyTdh.grant.submit")}
              </Button>
            </div>
          </div>
        </fieldset>
      </form>
    </Panel>
  );
}

function Panel({
  inSheet,
  review,
  locale,
  onClose,
  closeDisabled = false,
  children,
}: {
  readonly inSheet: boolean;
  readonly locale: SupportedLocale;
  readonly onClose: () => void;
  /** While its change is on its way, the form stays open to show it. */
  readonly closeDisabled?: boolean;
  readonly review: ReactNode;
  readonly children: ReactNode;
}) {
  const headingId = useId();
  const close = t(locale, "proxyTdh.grant.close");
  const content = (
    <>
      {children}
      {Boolean(review) && (
        <div className="tw-px-5 tw-pb-6 @3xl/proxy:tw-pl-[23.25rem]">
          {review}
        </div>
      )}
    </>
  );
  if (inSheet) {
    return (
      <div data-testid="proxy-tdh-grant-form">
        <p className={`${HELP} tw-mt-1 tw-px-5`}>
          {t(locale, "proxyTdh.grant.intro")}
        </p>
        {content}
      </div>
    );
  }
  return (
    <section
      aria-labelledby={headingId}
      className={`${CARD} tw-mt-5`}
      data-testid="proxy-tdh-grant-form"
    >
      <div className="tw-flex tw-items-start tw-justify-between tw-gap-4 tw-px-5 tw-pt-4">
        <div className="tw-min-w-0 tw-pt-1">
          <h3
            id={headingId}
            tabIndex={-1}
            className={`${HEADING} focus:tw-outline-none`}
          >
            {t(locale, "proxyTdh.grant.heading")}
          </h3>
          <p className={`${HELP} tw-mt-1 tw-max-w-2xl`}>
            {t(locale, "proxyTdh.grant.intro")}
          </p>
        </div>
        <button
          type="button"
          aria-label={close}
          title={close}
          disabled={closeDisabled}
          onClick={onClose}
          className="-tw-mr-3 tw-inline-flex tw-size-11 tw-shrink-0 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-400 tw-transition-colors tw-duration-150 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 @xl/proxy:tw-size-9 desktop-hover:hover:tw-text-white"
        >
          <XMarkIcon aria-hidden="true" className="tw-size-5" />
        </button>
      </div>
      {content}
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
