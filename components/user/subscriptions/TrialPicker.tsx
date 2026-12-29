import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useId } from "react";
import { trialText } from "./commitmentTrial.en-US";
import type { TrialChoice, TrialQuote } from "./commitmentTrialApi";

const control =
  "tw-min-h-11 tw-min-w-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-900 tw-px-2.5 tw-text-sm tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300";

function Copies({
  count,
  valid,
  onChange,
}: Readonly<{
  count: string;
  valid: boolean;
  onChange: (value: string) => void;
}>) {
  const id = useId();
  const step = (delta: number) => {
    const next = valid ? Number(count) + delta : 1;
    onChange(String(Math.min(999, Math.max(1, next))));
  };
  const buttonClass =
    control +
    " tw-min-w-11 tw-font-semibold disabled:tw-cursor-not-allowed disabled:tw-opacity-40";
  return (
    <div className="tw-grid tw-gap-2">
      <label htmlFor={id} className="tw-m-0 tw-font-medium tw-text-iron-100">
        {trialText["subscriptions.trial.quantity"]}
      </label>
      <div
        role="group"
        aria-label={trialText["subscriptions.trial.copyControls"]}
        className="tw-flex tw-flex-wrap tw-items-center tw-gap-1.5"
      >
        {[1, 2, 5, 10, 50].map((n) => (
          <button
            key={n}
            type="button"
            className={choiceClass}
            aria-pressed={count === String(n)}
            onClick={() => onChange(String(n))}
          >
            {n}
          </button>
        ))}
        <div className="tw-flex tw-gap-1.5">
          <button
            type="button"
            className={buttonClass}
            aria-label={trialText["subscriptions.trial.minus"]}
            disabled={valid && count === "1"}
            onClick={() => step(-1)}
          >
            <MinusIcon className="tw-size-5" aria-hidden="true" />
          </button>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className={
              control +
              " tw-w-16 tw-text-center !tw-text-base tw-font-semibold tw-tabular-nums"
            }
            value={count}
            aria-invalid={!valid}
            aria-describedby={!valid ? "commit-trial-count-error" : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            className={buttonClass}
            aria-label={trialText["subscriptions.trial.plus"]}
            disabled={valid && count === "999"}
            onClick={() => step(1)}
          >
            <PlusIcon className="tw-size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

const choiceClass =
  control +
  " aria-pressed:tw-border-primary-300 aria-pressed:tw-bg-primary-400/10 aria-pressed:tw-font-semibold aria-pressed:tw-text-primary-300";
const presets = [
  ["five", "subscriptions.trial.five"],
  ["next", "subscriptions.trial.next"],
  ["year", "subscriptions.trial.year"],
  ["epoch", "subscriptions.trial.epoch"],
  ["custom", "subscriptions.trial.custom"],
] as const;
type Custom = "cards" | "rolling" | "named";
type Selection = {
  mode: (typeof presets)[number][0];
  custom: Custom;
  quantity: string;
  cards: string;
  rolling: string;
  season?: number | undefined;
};
export const initialSelection: Selection = {
  mode: "next",
  quantity: "1",
  cards: "39",
  rolling: "1",
  custom: "cards",
};
export type TrialLimits = Pick<
  TrialQuote,
  "max_cards" | "current_season" | "remaining_cards"
>;
const validCount = (v: string) => /^[1-9]\d{0,2}$/u.test(v);
function customRange(
  s: Selection,
  quantity: number,
  max: number | undefined
): TrialChoice | undefined {
  if (s.custom === "named")
    return s.season === undefined
      ? undefined
      : { quantity, season_number: s.season };
  if (s.custom === "rolling")
    return validCount(s.rolling) && Number(s.rolling) <= 16
      ? { quantity, seasons: Number(s.rolling) }
      : undefined;
  if (validCount(s.cards) && max !== undefined && Number(s.cards) <= max)
    return { quantity, cards: Number(s.cards) };
  return undefined;
}
export function trialChoice(
  s: Selection,
  limits: TrialLimits
): TrialChoice | undefined {
  if (!validCount(s.quantity)) return;
  const quantity = Number(s.quantity);
  switch (s.mode) {
    case "five":
      return { quantity, cards: 5 };
    case "next":
      return { quantity, cards: 39 };
    case "epoch":
      return { quantity, seasons: 16 };
    case "year":
      return { quantity, seasons: 4 };
    case "custom":
      return customRange(s, quantity, limits.max_cards);
  }
}
export default function TrialPicker({
  selection: s,
  limits,
  onChange,
}: Readonly<{
  selection: Selection;
  limits: TrialLimits;
  onChange: (next: Selection) => void;
}>) {
  const quantityValid = validCount(s.quantity);
  const valid = !!trialChoice(s, limits);
  const custom = s.mode === "custom";
  const cards = s.custom === "cards";
  const closed = limits.remaining_cards === 0;
  const rangeMessage =
    s.custom === "named"
      ? "subscriptions.trial.closed"
      : "subscriptions.trial.rangeError";
  const nextOffset = closed ? 1 : 0;
  const named =
    limits.current_season === undefined
      ? undefined
      : limits.current_season + nextOffset;
  return (
    <div className="tw-grid tw-grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] tw-items-start tw-gap-4">
      <Copies
        count={s.quantity}
        valid={quantityValid}
        onChange={(quantity) => onChange({ ...s, quantity })}
      />
      <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
        <legend className="tw-mb-2 tw-text-sm tw-font-medium tw-text-iron-100">
          {trialText["subscriptions.trial.term"]}
        </legend>
        <div className="tw-flex tw-flex-wrap tw-gap-1.5">
          {presets.map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              disabled={mode === "custom" && limits.max_cards === undefined}
              aria-pressed={mode === s.mode}
              className={choiceClass}
              onClick={() => {
                if (
                  mode === "custom" &&
                  s.custom === "named" &&
                  s.season !== named
                )
                  onChange({ ...s, mode, custom: "cards", season: undefined });
                else onChange({ ...s, mode });
              }}
            >
              {trialText[label]}
            </button>
          ))}
        </div>
        {custom && (
          <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-end tw-gap-2">
            <button
              type="button"
              className={choiceClass}
              aria-pressed={cards}
              onClick={() => onChange({ ...s, custom: "cards" })}
            >
              {trialText["subscriptions.trial.byCount"]}
            </button>
            <button
              type="button"
              className={choiceClass}
              disabled={named === undefined}
              aria-pressed={s.custom === "named" && s.season === named}
              onClick={() => onChange({ ...s, custom: "named", season: named })}
            >
              {
                trialText[
                  closed
                    ? "subscriptions.trial.nextSeason"
                    : "subscriptions.trial.rest"
                ]
              }{" "}
              {named}
            </button>
            <button
              type="button"
              className={choiceClass}
              aria-pressed={s.custom === "rolling"}
              onClick={() => onChange({ ...s, custom: "rolling" })}
            >
              {trialText["subscriptions.trial.rolling"]}
            </button>
            {s.custom !== "named" && (
              <label className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                {
                  trialText[
                    cards
                      ? "subscriptions.trial.byCount"
                      : "subscriptions.trial.seasons"
                  ]
                }{" "}
                (1–{cards ? limits.max_cards : 16})
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className={control + " tw-w-20 !tw-text-base"}
                  value={cards ? s.cards : s.rolling}
                  aria-invalid={quantityValid && !valid}
                  aria-describedby={
                    quantityValid && !valid
                      ? "commit-trial-count-error"
                      : undefined
                  }
                  onChange={(e) =>
                    onChange({
                      ...s,
                      [cards ? "cards" : "rolling"]: e.target.value,
                    })
                  }
                />
              </label>
            )}
          </div>
        )}
        {(s.mode === "year" ||
          s.mode === "epoch" ||
          (custom && s.custom === "rolling")) && (
          <p className="tw-mb-0 tw-mt-2">
            {trialText["subscriptions.trial.rollingInfo"]}
          </p>
        )}
      </fieldset>
      {!valid && (
        <div role="alert" id="commit-trial-count-error">
          {quantityValid
            ? trialText[rangeMessage]
            : trialText["subscriptions.trial.range"]}
        </div>
      )}
    </div>
  );
}
