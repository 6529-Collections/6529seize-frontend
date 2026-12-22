"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useRef, useId, useState } from "react";
import type { Hex } from "viem";
import {
  WRAP_BUTTON,
  CHIP,
  ROW_FORM,
  INPUT,
  LABEL,
  HELP,
} from "@/components/user/proxy/proxyStyles";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { formatDecimalString } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import type { PtdhGrant } from "@/lib/chain-ptdh/gateway";
import {
  readCurrentGrant,
  readRecipient,
  readScopeObject,
} from "@/lib/chain-ptdh/grantReads";
import {
  objectRefOf,
  recipientOf,
  parseTdhAmount,
} from "@/lib/chain-ptdh/grantRules";
import type { PtdhActor } from "@/lib/chain-ptdh/ops";
import {
  ptdhRateRequest,
  rateError,
  type PtdhRateTarget,
} from "@/lib/chain-ptdh/rate";
import { assertPtdhRateValue, readPtdhRate } from "@/lib/chain-ptdh/rateReads";
import { ptdhFailureText } from "@/lib/chain-ptdh/writeWords";
import type { ProxyTdhWrite } from "./useProxyTdhWrite";

function ratingProblem(value: bigint | null, current: bigint) {
  if (value === null) return "proxyTdh.rate.invalid";
  if (value === current) return "proxyTdh.refused.PTDH_RATE_UNCHANGED";
  return "proxyTdh.refused.PTDH_RATE_VALUE";
}

function parseRating(text: string, locale: SupportedLocale) {
  const normalized = text.trim().replace(/^−/, "-");
  const parsed = parseTdhAmount(normalized.replace(/^-/, ""), locale);
  if ("problem" in parsed) return parsed.problem === "least" ? 0n : null;
  return normalized.startsWith("-") ? -parsed.value : parsed.value;
}

type Matter = PtdhRateTarget["matter"];
interface Selection {
  readonly matter: Matter;
  readonly category: string;
  readonly text: string;
}

async function ratingPrincipal(text: string, signal?: AbortSignal) {
  const named = recipientOf(text);
  if (!named || named.kind === "invalid") return null;
  const found = await readRecipient(named, signal);
  if (found.kind === "identity") return found.identity.principalId;
  return found.kind === "wallet" ? (found.of?.principalId ?? null) : null;
}

async function resolveTarget(
  { matter, category, text }: Selection,
  signal?: AbortSignal
): Promise<PtdhRateTarget> {
  if (matter === "waveRep") {
    const ref = objectRefOf(text);
    const wave =
      ref === null ? null : await readScopeObject("wave", ref, signal);
    if (wave?.found) return { matter, category, target: wave.id };
  } else {
    const target = await ratingPrincipal(text, signal);
    if (target) return { matter, category, target };
  }
  throw rateError("PTDH_RATE_TARGET", "Check the rating target.");
}

async function preview(
  actor: PtdhActor,
  grant: PtdhGrant,
  selection: Selection,
  signal?: AbortSignal
) {
  const [target, currentGrant] = await Promise.all([
    resolveTarget(selection, signal),
    readCurrentGrant(grant, "held", signal),
  ]);
  const facts = await readPtdhRate(actor, currentGrant, target, signal);
  return { target, facts };
}

export default function ProxyTdhRateForm({
  locale,
  principalId,
  wallet,
  grant,
  name,
  write,
  onClose,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex | null;
  readonly wallet: Hex;
  readonly grant: PtdhGrant;
  readonly name: string;
  readonly write: ProxyTdhWrite;
  readonly onClose: () => void;
}) {
  const id = useId();
  const pendingFocus = useRef(false);
  const focusStep = useCallback((element: HTMLElement | null) => {
    if (!element || !pendingFocus.current) return;
    pendingFocus.current = false;
    element.focus();
  }, []);
  const choices = (["rep", "nic", "waveRep"] as const).filter(
    (matter) => grant.scope.families[matter]
  );
  const [matter, setMatter] = useState<Matter>(choices[0] ?? "rep");
  const [text, setText] = useState("");
  const [category, setCategory] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [amount, setAmount] = useState("");
  const actor = {
    principal: principalId,
    signer: { kind: "wallet", address: wallet },
  } as const;
  const result = useQuery({
    queryKey: [
      QueryKey.PROXY_TDH,
      "rate",
      grant.grantId,
      principalId,
      wallet,
      selection,
    ],
    queryFn: ({ signal }) =>
      selection && preview(actor, grant, selection, signal),
    enabled: selection !== null,
    retry: false,
  });
  const shown = result.isError || result.isFetching ? null : result.data;
  const value = parseRating(amount, locale);
  const n = (v: bigint) => formatDecimalString(locale, v.toString());
  const valid =
    shown &&
    value !== null &&
    value !== shown.facts.current &&
    value >= -shown.facts.maxMagnitude &&
    value <= shown.facts.maxMagnitude;
  const review = () => {
    if (!valid || !selection) return;
    write.start({ op: "PTDH_RATE", key: grant.grantId }, async (address) => {
      const signer = { ...actor, signer: { kind: "wallet", address } } as const;
      const { target, facts } = await preview(signer, grant, selection);
      if (
        shown.target.target !== target.target ||
        shown.facts.priorVersion !== facts.priorVersion ||
        shown.facts.current !== facts.current
      ) {
        throw rateError("PTDH_CHANGED", "The rating changed.");
      }
      assertPtdhRateValue(facts, value);
      return {
        operation: ptdhRateRequest(signer, {
          ...target,
          grantId: grant.grantId,
          priorVersion: facts.priorVersion,
          value,
        }),
        note: [
          t(locale, `proxyTdh.rate.confirm.${target.matter}`, {
            name,

            target: selection.text,
            was: n(facts.current),
            value: n(value),
          }),
          ...(target.category
            ? [
                t(locale, "proxyTdh.rate.categoryName", {
                  category: target.category,
                }),
              ]
            : []),
          target.target,
          t(locale, "proxyTdh.rate.fee"),
        ],
      };
    });
  };
  const nextAction = result.isError
    ? "proxyTdh.rate.retry"
    : "proxyTdh.rate.review";
  return (
    <form
      className={`${ROW_FORM} tw-col-span-full`}
      onSubmit={(event) => {
        event.preventDefault();
        if (write.locked) return;
        if (!selection) {
          pendingFocus.current = true;
          setSelection({
            matter,
            category: matter === "nic" ? "" : category.trim(),
            text: text.trim(),
          });
        } else if (result.isError) {
          pendingFocus.current = true;
          void result.refetch();
        } else review();
      }}
    >
      <p
        id={`${id}-label`}
        className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-100 [overflow-wrap:anywhere]"
      >
        {t(locale, "proxyTdh.rate.label", { name })}
      </p>
      <fieldset
        className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
        disabled={write.locked}
        aria-labelledby={`${id}-label`}
      >
        {selection === null ? (
          <>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {choices.map((choice) => (
                <label key={choice} className={CHIP}>
                  <input
                    type="radio"
                    className="tw-sr-only"
                    name={id}
                    checked={choice === matter}
                    onChange={() => {
                      setMatter(choice);
                      setText("");
                      setCategory("");
                    }}
                  />
                  {t(locale, `proxyTdh.grant.kind.${choice}`)}
                </label>
              ))}
            </div>
            <div className="tw-mt-5 tw-grid tw-gap-5 @3xl/proxy:tw-grid-cols-2">
              <label className="tw-min-w-0">
                <span className={LABEL}>
                  {t(
                    locale,
                    matter === "waveRep"
                      ? "proxyTdh.rate.wave"
                      : "proxyTdh.rate.handle"
                  )}
                </span>
                <input
                  className={INPUT}
                  autoComplete="off"
                  spellCheck={false}
                  required
                  ref={focusStep}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              {matter !== "nic" && (
                <label className="tw-min-w-0">
                  <span className={LABEL}>
                    {t(
                      locale,
                      matter === "rep"
                        ? "proxyTdh.rate.category"
                        : "proxyTdh.rate.optionalCategory"
                    )}
                  </span>
                  <input
                    className={INPUT}
                    autoComplete="off"
                    maxLength={100}
                    required={matter === "rep"}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </label>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="tw-m-0 tw-break-all tw-text-sm tw-leading-5 tw-text-iron-200">
              {[
                t(locale, `proxyTdh.grant.kind.${selection.matter}`),
                selection.text,
                selection.category,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {result.isFetching && (
              <p className={`${HELP} tw-mt-2`} role="status">
                {t(locale, "proxyTdh.rate.checking")}
              </p>
            )}
            {result.isError && (
              <p
                className="tw-m-0 tw-mt-2 tw-text-sm tw-leading-5 tw-text-error"
                tabIndex={-1}
                ref={focusStep}
                role="alert"
              >
                {ptdhFailureText(locale, result.error)}
              </p>
            )}
            {shown && (
              <>
                <label htmlFor={id} className={`${LABEL} tw-mt-5`}>
                  {t(locale, "proxyTdh.rate.value")}
                </label>
                <input
                  className={INPUT}
                  id={id}
                  type="text"
                  maxLength={22}
                  ref={focusStep}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-invalid={amount !== "" && !valid}
                  aria-describedby={`${id}-hint`}
                />
                <p id={`${id}-hint`} className={`${HELP} tw-mt-2`}>
                  {t(locale, "proxyTdh.rate.range", {
                    current: n(shown.facts.current),
                    min: n(-shown.facts.maxMagnitude),
                    max: n(shown.facts.maxMagnitude),
                  })}
                  <span className="tw-block tw-text-error" aria-live="polite">
                    {amount !== "" &&
                      !valid &&
                      t(locale, ratingProblem(value, shown.facts.current))}
                  </span>
                </p>
              </>
            )}
          </>
        )}
        <div className="tw-mt-5 tw-flex tw-flex-wrap tw-gap-2">
          <Button
            className={WRAP_BUTTON}
            type="submit"
            variant="primary"
            size="sm"
            disabled={
              selection !== null
                ? !result.isError && !valid
                : !text.trim() || (matter === "rep" && !category.trim())
            }
          >
            {t(locale, selection === null ? "proxyTdh.rate.check" : nextAction)}
          </Button>
          <Button
            className={WRAP_BUTTON}
            variant="secondary"
            size="sm"
            onClick={() => {
              if (selection) {
                pendingFocus.current = true;
                setSelection(null);
                setAmount("");
              } else onClose();
            }}
          >
            {t(
              locale,
              selection ? "proxyTdh.rate.back" : "proxyTdh.rate.cancel"
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
