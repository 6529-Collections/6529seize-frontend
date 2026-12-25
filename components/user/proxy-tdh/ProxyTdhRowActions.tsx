"use client";

import { useRef, useId, useState } from "react";
import type { Hex } from "viem";
import {
  WRAP_BUTTON,
  ACTIONS,
  ROW_FORM,
  INPUT,
  LABEL,
  HELP,
} from "@/components/user/proxy/proxyStyles";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { PtdhGrant } from "@/lib/chain-ptdh/gateway";
import {
  readIdentityFacts,
  readCurrentGrant,
} from "@/lib/chain-ptdh/grantReads";
import { dateOfDay, dayOfDate, endRangeOf } from "@/lib/chain-ptdh/grantRules";
import { ptdhEndSetRequest, ptdhRevokeRequest } from "@/lib/chain-ptdh/ops";
import { dayText } from "@/lib/chain-ptdh/words";
import { endSentences, endSetSentence } from "@/lib/chain-ptdh/writeWords";
import ProxyTdhRateForm from "./ProxyTdhRateForm";
import ProxyTdhWriteStatus from "./ProxyTdhWriteStatus";
import type { ProxyTdhWrite } from "./useProxyTdhWrite";

/**
 * End a proxy and Change when a proxy ends, on one running row of the
 * identity's own lists. `side` is "granted" on Proxy TDH you granted, where
 * `name` is the proxy, and "held" on Proxy TDH you hold, where `name` is
 * the identity that granted it. Either side can make the end earlier;
 * only the identity that granted it can make it later.
 */
export default function ProxyTdhRowActions({
  locale,
  principalId,
  side,
  grant,
  name,
  wallet,
  tdhDay,
  write,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly side: "granted" | "held";
  readonly grant: PtdhGrant;
  readonly name: string;
  readonly wallet: Hex;
  /** Today's TDH day, as last read; null until read. */
  readonly tdhDay: number | null;
  readonly write: ProxyTdhWrite;
}) {
  const formId = useId();
  const rateToggle = useRef<HTMLButtonElement>(null);
  const dateToggle = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(false);
  const { rep, nic, waveRep } = grant.scope.families;
  const canRate = side === "held" && (rep || nic || waveRep);
  const standalone = side === "held" && grant.grantee.kind === "wallet";
  const [dateText, setDateText] = useState(() => dateOfDay(grant.endDay));
  const mine = write.target?.key === grant.grantId;
  const actor = (address: Hex) =>
    ({
      principal: standalone ? null : principalId,
      signer: { kind: "wallet", address },
    }) as const;

  const end = () => {
    setEditing(false);
    setRating(false);
    write.start({ op: "PTDH_REVOKE", key: grant.grantId }, async (address) => {
      const current = await readCurrentGrant(grant, side);
      return {
        operation: ptdhRevokeRequest(actor(address), {
          grantIds: [grant.grantId],
        }),
        note: endSentences(locale, { side, grant: current, name }),
      };
    });
  };

  const { range, newDay, dateNote } = checkDate(
    locale,
    side,
    grant,
    tdhDay,
    dateText
  );
  const setEnd = () => {
    if (newDay === null) {
      return;
    }
    const endDay = newDay;
    write.start({ op: "PTDH_END_SET", key: grant.grantId }, async (address) => {
      // Today's TDH day, read again: the range moves when the day turns.
      const [{ tdhDay: today }, current] = await Promise.all([
        readIdentityFacts(principalId),
        readCurrentGrant(grant, side),
      ]);
      if (today === null) {
        throw new ChainOperationError(
          "rejected",
          t(locale, "proxyTdh.grant.noDay")
        );
      }
      const fresh = endRangeOf(
        today,
        "endSet",
        side === "held" ? grant.endDay : null
      );
      if (endDay < fresh.least || endDay > fresh.most) {
        throw new ChainOperationError(
          "rejected",
          dateHint(locale, side, fresh, null)
        );
      }
      return {
        operation: ptdhEndSetRequest(actor(address), {
          grant: current,
          endDay,
          tdhDay: today,
        }),
        note: [endSetSentence(locale, { side, grant, name, endDay })],
      };
    });
  };

  const ids = { date: `${formId}-date`, note: `${formId}-note` };

  return (
    <>
      <div
        className={`${ACTIONS} tw-flex tw-flex-wrap tw-gap-2 @[68rem]/proxy:tw-justify-end`}
      >
        <Button
          className={WRAP_BUTTON}
          variant="secondary"
          size="sm"
          disabled={write.locked}
          aria-label={t(locale, "proxyTdh.end.actionLabel", { party: name })}
          onClick={end}
        >
          {t(locale, "proxyTdh.end.action")}
        </Button>
        <Button
          className={WRAP_BUTTON}
          variant={editing ? "filterSelected" : "secondary"}
          size="sm"
          disabled={write.locked}
          ref={dateToggle}
          aria-expanded={editing}
          aria-label={t(locale, "proxyTdh.endSet.actionLabel", { party: name })}
          onClick={() => {
            setRating(false);
            setDateText(dateOfDay(grant.endDay));
            setEditing((open) => !open);
          }}
        >
          {t(locale, "proxyTdh.endSet.action")}
        </Button>
        {canRate && (
          <Button
            className={WRAP_BUTTON}
            variant={rating ? "filterSelected" : "secondary"}
            size="sm"
            disabled={write.locked}
            ref={rateToggle}
            aria-expanded={rating}
            aria-label={t(locale, "proxyTdh.rate.label", { name })}
            onClick={() => {
              setEditing(false);
              setRating((open) => !open);
            }}
          >
            {t(locale, "proxyTdh.rate.open")}
          </Button>
        )}
      </div>
      {rating && (
        <ProxyTdhRateForm
          locale={locale}
          principalId={standalone ? null : principalId}
          wallet={wallet}
          grant={grant}
          name={name}
          write={write}
          onClose={() => {
            setRating(false);
            rateToggle.current?.focus();
          }}
        />
      )}
      {editing && (
        <form
          className={`${ROW_FORM} tw-col-span-full`}
          onSubmit={(event) => {
            event.preventDefault();
            setEnd();
          }}
        >
          <p className={HELP}>{t(locale, "proxyTdh.endSet.rule")}</p>
          <div className="tw-min-w-0">
            <label htmlFor={ids.date} className={LABEL}>
              {t(locale, "proxyTdh.endSet.label")}
            </label>
            <input
              id={ids.date}
              disabled={write.locked}
              type="date"
              className={`${INPUT} sm:tw-max-w-xs`}
              value={dateText}
              min={range === null ? undefined : dateOfDay(range.least)}
              max={range === null ? undefined : dateOfDay(range.most)}
              aria-describedby={ids.note}
              onChange={(event) => setDateText(event.target.value)}
            />
            <p id={ids.note} className={`${HELP} tw-mt-2`} aria-live="polite">
              {dateHint(locale, side, range, dateNote)}
            </p>
            <div className="tw-mt-4 tw-flex tw-flex-wrap tw-gap-2">
              <Button
                className={WRAP_BUTTON}
                type="submit"
                variant="primary"
                size="sm"
                disabled={newDay === null || write.locked}
              >
                {t(locale, "proxyTdh.endSet.submit")}
              </Button>
              <Button
                className={WRAP_BUTTON}
                variant="secondary"
                size="sm"
                disabled={write.locked}
                onClick={() => {
                  setEditing(false);
                  dateToggle.current?.focus();
                }}
              >
                {t(locale, "proxyTdh.endSet.cancel")}
              </Button>
            </div>
          </div>
        </form>
      )}
      {mine && (
        <ProxyTdhWriteStatus
          locale={locale}
          op={write.target.op}
          state={write.state}
          note={write.note}
          onConfirm={() => void write.confirm()}
          onCancel={write.cancel}
        />
      )}
    </>
  );
}

function checkDate(
  locale: SupportedLocale,
  side: "held" | "granted",
  grant: PtdhGrant,
  tdhDay: number | null,
  dateText: string
) {
  const endNow = side === "held" ? grant.endDay : null;
  const range = tdhDay === null ? null : endRangeOf(tdhDay, "endSet", endNow);
  const picked = dayOfDate(dateText);
  let dateNote: string | null = null;
  let newDay: number | null = null;
  if (range !== null && range.least <= range.most) {
    if (picked === null) {
      dateNote = t(locale, "proxyTdh.grant.pickDate");
    } else if (picked === grant.endDay) {
      dateNote = t(locale, "proxyTdh.endSet.unchanged");
    } else if (picked < range.least) {
      dateNote = t(locale, "proxyTdh.grant.tooEarly", {
        date: dayText(locale, range.least),
      });
    } else if (picked > range.most) {
      dateNote = t(locale, "proxyTdh.grant.tooLate", {
        date: dayText(locale, range.most),
      });
    } else {
      newDay = picked;
      dateNote = t(locale, "proxyTdh.endSet.ends", {
        date: dayText(locale, picked),
        was: dayText(locale, grant.endDay),
      });
    }
  }

  return { range, newDay, dateNote };
}

function dateHint(
  locale: SupportedLocale,
  side: "held" | "granted",
  range: ReturnType<typeof endRangeOf> | null,
  dateNote: string | null
) {
  if (!range) return t(locale, "proxyTdh.grant.noDay");
  if (range.least > range.most) {
    return t(locale, "proxyTdh.endSet.cannotSooner");
  }
  const key =
    side === "granted"
      ? "proxyTdh.endSet.grantedNote"
      : "proxyTdh.endSet.heldNote";
  return [
    dateNote,
    t(locale, key, {
      least: dayText(locale, range.least),
      most: dayText(locale, range.most),
    }),
  ]
    .filter(Boolean)
    .join(" ");
}
