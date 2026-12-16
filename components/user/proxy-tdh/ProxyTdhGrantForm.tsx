"use client";

import { useQuery } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";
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
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { PtdhParty } from "@/lib/chain-ptdh/gateway";
import {
  readGrantFacts,
  readRecipient,
  readScopeObject,
  type PtdhGrantFacts,
  type PtdhRecipient,
} from "@/lib/chain-ptdh/grantReads";
import {
  PTDH_SCOPE_KINDS_FIRST,
  PTDH_SCOPE_KINDS_MORE,
  dateOfDay,
  dayOfDate,
  endRangeOf,
  grantRoom,
  objectRefOf,
  parseTdhAmount,
  recipientOf,
  scopeKindNamesObject,
  scopeOfKind,
  scopeViewOf,
  tooManyOf,
  type PtdhScopeKind,
} from "@/lib/chain-ptdh/grantRules";
import { ptdhGrantRequest } from "@/lib/chain-ptdh/ops";
import { ptdhSignStop, readPtdhSigning } from "@/lib/chain-ptdh/signRules";
import { dayText, partyWords, tdhText } from "@/lib/chain-ptdh/words";
import { grantSentences, signStopText } from "@/lib/chain-ptdh/writeWords";
import ProxyTdhWriteStatus from "./ProxyTdhWriteStatus";
import type { ProxyTdhWrite } from "./useProxyTdhWrite";

/** The end dates offered as one choice, as the validator app offers them. */
const QUICK_DAYS = [7, 30, 90] as const;
const DEFAULT_DAYS = 30;
const TYPING_MS = 400;
const GRANT_TARGET = { op: "PTDH_GRANT", key: "grant" } as const;
const AMOUNT_PROBLEM = {
  format: "proxyTdh.grant.amountFormat",
  least: "proxyTdh.grant.amountLeast",
  most: "proxyTdh.grant.amountMost",
} as const;

const lower = (value: string): string => value.toLowerCase();

type Until =
  | { readonly kind: "days"; readonly days: number }
  | {
      readonly kind: "date";
      readonly text: string;
    };

/** The holder a recipient read names, with its words, or why it can't hold. */
type Holder =
  | { readonly ok: true; readonly party: PtdhParty; readonly name: string }
  | { readonly ok: false };

function holderOf(
  locale: SupportedLocale,
  recipient: PtdhRecipient,
  facts: PtdhGrantFacts
): {
  readonly holder: Holder;
  readonly text: string;
  readonly instead?: string;
} {
  const own = (wallet: string): boolean =>
    facts.wallets.some((mine) => lower(mine) === lower(wallet));
  if (recipient.kind === "noHandle") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toNoHandle", {
        handle: recipient.handle,
      }),
    };
  }
  if (recipient.kind === "wallet") {
    const of = recipient.of;
    if (
      own(recipient.wallet) ||
      (of !== null && lower(of.principalId) === lower(facts.principalId))
    ) {
      return {
        holder: { ok: false },
        text: t(locale, "proxyTdh.grant.toSelf"),
      };
    }
    const party: PtdhParty = {
      kind: "wallet",
      principalId: null,
      wallet: recipient.wallet,
    };
    const name = partyWords(locale, party);
    if (of === null) {
      return {
        holder: { ok: true, party, name },
        text: t(locale, "proxyTdh.grant.toWalletFree"),
      };
    }
    const ofName =
      of.handle ?? partyWords(locale, identityParty(of.principalId));
    return {
      holder: { ok: true, party, name },
      text: t(locale, "proxyTdh.grant.toWalletOf", { name: ofName }),
      ...(of.handle !== null && of.kind === "person"
        ? { instead: of.handle }
        : {}),
    };
  }
  const { identity } = recipient;
  if (lower(identity.principalId) === lower(facts.principalId)) {
    return { holder: { ok: false }, text: t(locale, "proxyTdh.grant.toSelf") };
  }
  if (identity.kind !== "person") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toShared"),
    };
  }
  if (identity.status !== "active" && identity.status !== "held") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toInactive"),
    };
  }
  const party = identityParty(identity.principalId);
  const name = identity.handle ?? partyWords(locale, party);
  const level = identity.level?.level;
  return {
    holder: { ok: true, party, name },
    text:
      typeof level === "number"
        ? t(locale, "proxyTdh.grant.toIdentity", { name, level })
        : t(locale, "proxyTdh.grant.toIdentityNoLevel", { name }),
  };
}

const identityParty = (principalId: Hex): PtdhParty => ({
  kind: "identity",
  principalId,
  wallet: null,
});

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
  const [objectText, setObjectText] = useState("");
  const [amountText, setAmountText] = useState("");
  const [until, setUntil] = useState<Until>({
    kind: "days",
    days: DEFAULT_DAYS,
  });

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

  if (facts.isPending) {
    return (
      <Panel locale={locale} onClose={onClose}>
        <p className="tw-m-0 tw-text-sm tw-text-iron-400" role="status">
          {t(locale, "proxyTdh.grant.loading")}
        </p>
      </Panel>
    );
  }
  if (facts.isError) {
    return (
      <Panel locale={locale} onClose={onClose}>
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.readError")}
        </p>
      </Panel>
    );
  }
  const known = facts.data;
  if (known.tdh === null || known.tdh < 1n) {
    return (
      <Panel locale={locale} onClose={onClose}>
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.noTdh")}
        </p>
      </Panel>
    );
  }
  if (known.tdhDay === null) {
    return (
      <Panel locale={locale} onClose={onClose}>
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.noDay")}
        </p>
      </Panel>
    );
  }
  const cap = known.tdh;
  const tdhDay = known.tdhDay;

  // Who holds it.
  const read =
    recipient.data !== undefined && recipient.data !== null
      ? holderOf(locale, recipient.data, known)
      : null;
  let toNote: string | null = null;
  if (named?.kind === "invalid") {
    toNote = t(locale, "proxyTdh.grant.toInvalid");
  } else if (named !== null && recipient.isFetching) {
    toNote = t(locale, "proxyTdh.grant.checking");
  } else if (named !== null && recipient.isError) {
    toNote = t(locale, "proxyTdh.grant.toUnread");
  } else if (read !== null) {
    toNote = read.text;
  }
  const holder =
    named && !recipient.isError && !recipient.isFetching && read?.holder.ok
      ? read.holder
      : null;

  // What it covers.
  let objectNote: string | null = null;
  let objectId: Hex | null = null;
  if (objectKind !== null && objectText.trim() !== "") {
    if (ref === null) {
      objectNote = t(locale, "proxyTdh.grant.objectInvalid");
    } else if (object.isFetching) {
      objectNote = t(locale, "proxyTdh.grant.checking");
    } else if (object.isError) {
      objectNote = t(locale, "proxyTdh.grant.objectUnread");
    } else if (object.data?.found === false) {
      objectNote = t(
        locale,
        objectKind === "wave"
          ? "proxyTdh.grant.waveMissing"
          : "proxyTdh.grant.decisionMissing"
      );
    } else if (object.data?.found === true) {
      if (object.data.open) {
        objectId = object.data.id;
        objectNote = t(
          locale,
          objectKind === "wave"
            ? "proxyTdh.grant.waveFound"
            : "proxyTdh.grant.decisionFound"
        );
      } else {
        objectNote = t(
          locale,
          objectKind === "wave"
            ? "proxyTdh.grant.waveClosed"
            : "proxyTdh.grant.decisionEnded"
        );
      }
    }
  }
  const scope = kind === null ? null : scopeOfKind(kind, objectId);
  const tooMany =
    scope === null ? null : tooManyOf(scope, known.holder, known.granted, 1);
  const room =
    scope === null
      ? null
      : grantRoom(scope, {
          cap,
          holder: known.holder,
          spent: known.spent,
          granted: known.granted,
        });

  // How much.
  const amount = parseTdhAmount(amountText);
  let amountNote: string | null = null;
  let amountValue: bigint | null = null;
  if ("problem" in amount) {
    if (amount.problem !== "empty") {
      amountNote = t(locale, AMOUNT_PROBLEM[amount.problem]);
    }
  } else if (room !== null && amount.value > room) {
    amountNote = t(locale, "proxyTdh.grant.amountOver", {
      most: tdhText(locale, room.toString()),
    });
  } else {
    amountValue = amount.value;
  }

  // Until when.
  const range = endRangeOf(tdhDay, "grant");
  let endDay: number | null = null;
  let untilNote: string | null = null;
  if (until.kind === "days") {
    endDay = tdhDay + until.days;
  } else {
    const picked = dayOfDate(until.text);
    if (picked === null) {
      untilNote = t(locale, "proxyTdh.grant.pickDate");
    } else if (picked < range.least) {
      untilNote = t(locale, "proxyTdh.grant.tooEarly", {
        date: dayText(locale, range.least),
      });
    } else if (picked > range.most) {
      untilNote = t(locale, "proxyTdh.grant.tooLate", {
        date: dayText(locale, range.most),
      });
    } else {
      endDay = picked;
    }
  }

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
    if (
      !ready ||
      holder === null ||
      scope === null ||
      named === null ||
      named.kind === "invalid"
    ) {
      return;
    }
    const chosen = { scope, amount: amountValue, endDay, holder };
    write.start(GRANT_TARGET, async (signer) => {
      // Read again just before the draft: a grant past the caps or the end
      // day's range is refused only after the fee is charged.
      const [fresh, resolved, selected] = await Promise.all([
        readGrantFacts(principalId),
        readRecipient(named),
        objectKind && ref ? readScopeObject(objectKind, ref) : null,
      ]);
      const checked = holderOf(locale, resolved, fresh).holder;
      if (
        !checked.ok ||
        checked.party.principalId !== chosen.holder.party.principalId ||
        checked.party.wallet !== chosen.holder.party.wallet ||
        (selected &&
          (!selected.found || !selected.open || selected.id !== objectId))
      ) {
        throw new ChainOperationError(
          "rejected",
          t(locale, "proxyTdh.write.changed")
        );
      }
      const day = fresh.tdhDay;
      const freshRange = day === null ? null : endRangeOf(day, "grant");
      if (
        day === null ||
        freshRange === null ||
        chosen.endDay < freshRange.least ||
        chosen.endDay > freshRange.most
      ) {
        throw new ChainOperationError(
          "rejected",
          t(locale, "proxyTdh.refused.PTDH_END_DAY")
        );
      }
      const most =
        fresh.tdh === null
          ? 0n
          : grantRoom(chosen.scope, {
              cap: fresh.tdh,
              holder: fresh.holder,
              spent: fresh.spent,
              granted: fresh.granted,
            });
      if (chosen.amount > most) {
        throw new ChainOperationError(
          "rejected",
          t(locale, "proxyTdh.grant.amountOver", {
            most: tdhText(locale, most.toString()),
          })
        );
      }
      if (tooManyOf(chosen.scope, fresh.holder, fresh.granted, 1) !== null) {
        throw new ChainOperationError(
          "rejected",
          t(locale, "proxyTdh.refused.PTDH_TOO_MANY")
        );
      }
      return {
        operation: ptdhGrantRequest(
          {
            principal: principalId,
            signer: { kind: "wallet", address: signer },
          },
          {
            scope: chosen.scope,
            endDay: chosen.endDay,
            tdhDay: day,
            grantees: [chosen.holder.party],
            amounts: [chosen.amount],
            grantorWallets: fresh.wallets,
          }
        ),
        note: grantSentences(locale, {
          name: chosen.holder.party.wallet ?? chosen.holder.name,
          amount: chosen.amount,
          scope: scopeViewOf(chosen.scope),
          endDay: chosen.endDay,
        }),
      };
    });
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
  const showStatus = write.target?.key === GRANT_TARGET.key;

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
              id={ids.to}
              className={CHAIN_INPUT_CLASS}
              value={toText}
              placeholder={t(locale, "proxyTdh.grant.toPlaceholder")}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={toNote === null ? undefined : ids.toNote}
              onChange={(event) => setToText(event.target.value)}
            />
            {toNote !== null && (
              <p
                id={ids.toNote}
                className={CHAIN_HINT_CLASS}
                aria-live="polite"
              >
                {toNote}
              </p>
            )}
            {read?.instead !== undefined && (
              <button
                type="button"
                className="tw-mt-1.5 tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-medium tw-text-primary-400 hover:tw-text-primary-300"
                onClick={() => setToText(read.instead ?? "")}
              >
                {t(locale, "proxyTdh.grant.toInstead", { name: read.instead })}
              </button>
            )}
          </div>

          <fieldset className="tw-m-0 tw-border-0 tw-p-0">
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
                className="tw-mt-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-medium tw-text-primary-400 hover:tw-text-primary-300"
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
                {objectNote !== null && (
                  <p
                    id={ids.objectNote}
                    className={CHAIN_HINT_CLASS}
                    aria-live="polite"
                  >
                    {objectNote}
                  </p>
                )}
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
                  { have: tooMany.have, most: tooMany.most }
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
              {amountNote ??
                (room === null
                  ? t(locale, "proxyTdh.grant.yourTdh", {
                      tdh: tdhText(locale, cap.toString()),
                    })
                  : room > 0n
                    ? t(locale, "proxyTdh.grant.amountRoom", {
                        most: tdhText(locale, room.toString()),
                      })
                    : t(locale, "proxyTdh.grant.amountNoRoom"))}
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

          <Button type="submit" variant="primary" size="sm" disabled={!ready}>
            {t(locale, "proxyTdh.grant.submit")}
          </Button>
        </fieldset>
      </form>
      {showStatus && (
        <ProxyTdhWriteStatus
          locale={locale}
          op="PTDH_GRANT"
          state={write.state}
          note={write.note}
          onConfirm={() => void write.confirm()}
          onCancel={write.cancel}
        />
      )}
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
