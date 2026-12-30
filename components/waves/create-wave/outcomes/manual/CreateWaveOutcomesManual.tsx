"use client";

import "@/i18n/namespaces/wave-creation-settings";
import { useEffect, useState } from "react";
import type {
  CreateWaveOutcomeConfig,
  CreateWaveOutcomeConfigWinnersConfig,
} from "@/types/waves.types";
import {
  CreateWaveOutcomeType,
  CreateWaveOutcomeConfigWinnersCreditValueType,
} from "@/types/waves.types";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import Button from "@/components/utils/button/Button";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import {
  CREATE_WAVE_OUTCOME_FLOATING_LABEL_CLASSES,
  CREATE_WAVE_OUTCOME_LIGHT_INPUT_CLASSES,
  getCreateWaveOutcomeInputStateClasses,
  getCreateWaveOutcomeLabelStateClasses,
} from "../createWaveOutcomeStyles";

const MIN_WINNING_POSITION = 1;
const MAX_WINNING_POSITION = 10_000;

function parseWinningPositions(
  input: string
): CreateWaveOutcomeConfigWinnersConfig | MessageKey {
  // Keep only the furthest end at each start. Even overlapping ranges
  // need just one pass through the positions, regardless of repetition.
  const ends = new Map<number, number>();
  let last = 0;
  for (const segment of input.split(",")) {
    const [left = "", right = left, extra] = segment.split("-", 3);
    const from = left.trim();
    const to = right.trim();
    if (extra !== undefined || !/^\d+$/.test(from) || !/^\d+$/.test(to)) {
      return "waves.creationSettings.winners.positionsInvalid";
    }

    const start = Number(from);
    const end = Number(to);
    if (
      Math.min(start, end) < MIN_WINNING_POSITION ||
      Math.max(start, end) > MAX_WINNING_POSITION
    ) {
      return "waves.creationSettings.winners.positionsBounds";
    }
    if (start > end) {
      return "waves.creationSettings.winners.positionsReversed";
    }

    ends.set(start, Math.max(end, ends.get(start) ?? 0));
    last = Math.max(last, end);
  }

  const winners: CreateWaveOutcomeConfigWinnersConfig["winners"] = [];
  let through = 0;
  let totalAmount = 0;
  for (let position = 1; position <= last; position++) {
    through = Math.max(through, ends.get(position) ?? 0);
    const value = position <= through ? 1 : 0;
    totalAmount += value;
    winners.push({ value });
  }
  return {
    creditValueType: CreateWaveOutcomeConfigWinnersCreditValueType.ABSOLUTE_VALUE,
    winners,
    totalAmount,
  };
}

export default function CreateWaveOutcomesManual({
  waveType,
  onOutcome,
  onCancel,
}: {
  readonly waveType: ApiWaveType;
  readonly onOutcome: (outcome: CreateWaveOutcomeConfig) => void;
  readonly onCancel: () => void;
}) {
  const locale = useBrowserLocale();
  const [value, setValue] = useState<string>("");
  const [positions, setPositions] = useState<string>("");
  const [positionsError, setPositionsError] = useState<MessageKey | null>(null);

  const onValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
  };

  const onPositionsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (/^[0-9,\s-]*$/.test(value)) {
      setPositions(value);
      setPositionsError(null);
    }
  };

  const [isInputEmptyError, setIsInputEmptyError] = useState<boolean>(false);

  useEffect(() => setIsInputEmptyError(false), [value]);

  const isRankWave = waveType === ApiWaveType.Rank;
  const manualErrorId = "outcome-manual-error";
  const positionsErrorId = "outcome-positions-error";

  const onSubmit = () => {
    if (!value) {
      setIsInputEmptyError(!value);
      return;
    }

    if (isRankWave) {
      if (!positions.trim()) {
        setPositionsError("waves.creationSettings.winners.positionsRequired");
        return;
      }

      const parsed = parseWinningPositions(positions);
      if (typeof parsed === "string") {
        setPositionsError(parsed);
        return;
      }

      onOutcome({
        title: value,
        type: CreateWaveOutcomeType.MANUAL,
        credit: null,
        category: null,
        winnersConfig: parsed,
      });
    } else {
      onOutcome({
        title: value,
        type: CreateWaveOutcomeType.MANUAL,
        credit: null,
        category: null,
        winnersConfig: null,
      });
    }
  };

  return (
    <div className="tw-col-span-full">
      <div className="tw-flex tw-flex-col tw-gap-y-6 tw-pt-[0.5px]">
        <div className="tw-grid tw-gap-x-5 tw-gap-y-4">
          <div>
            <div className="tw-group tw-relative tw-w-full">
              <input
                type="text"
                value={value}
                onChange={onValueChange}
                id="outcome-manual"
                autoComplete="off"
                aria-invalid={isInputEmptyError}
                aria-describedby={isInputEmptyError ? manualErrorId : undefined}
                className={`${getCreateWaveOutcomeInputStateClasses({
                  hasError: isInputEmptyError,
                  hasValue: value.length > 0,
                })} ${CREATE_WAVE_OUTCOME_LIGHT_INPUT_CLASSES}`}
                placeholder=" "
              />
              <label
                htmlFor="outcome-manual"
                className={`${getCreateWaveOutcomeLabelStateClasses(
                  isInputEmptyError
                )} ${CREATE_WAVE_OUTCOME_FLOATING_LABEL_CLASSES}`}
              >
                {t(locale, "waves.creationSettings.creation.manualAction")}
              </label>
            </div>
            {isInputEmptyError && (
              <div
                id={manualErrorId}
                role="alert"
                className="tw-flex tw-items-center tw-gap-x-2 tw-pt-1.5"
              >
                <svg
                  className="tw-size-5 tw-flex-shrink-0 tw-text-error"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M12 8V12M12 16H12.01M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="tw-text-xs tw-font-medium tw-text-error">
                  {t(
                    locale,
                    "waves.creationSettings.creation.manualActionRequired"
                  )}
                </div>
              </div>
            )}
          </div>
          {isRankWave && (
            <div>
              <div className="tw-group tw-relative tw-w-full">
                <input
                  type="text"
                  value={positions}
                  onChange={onPositionsChange}
                  id="outcome-positions"
                  autoComplete="off"
                  aria-invalid={Boolean(positionsError)}
                  aria-describedby={
                    positionsError ? positionsErrorId : undefined
                  }
                  className={`${getCreateWaveOutcomeInputStateClasses({
                    hasError: Boolean(positionsError),
                    hasValue: positions.length > 0,
                  })} ${CREATE_WAVE_OUTCOME_LIGHT_INPUT_CLASSES}`}
                  placeholder=" "
                />
                <label
                  htmlFor="outcome-positions"
                  className={`${getCreateWaveOutcomeLabelStateClasses(
                    Boolean(positionsError)
                  )} ${CREATE_WAVE_OUTCOME_FLOATING_LABEL_CLASSES}`}
                >
                  {t(
                    locale,
                    "waves.creationSettings.winners.winningPositionsLabel"
                  )}
                </label>
              </div>
              {positionsError && (
                <div
                  id={positionsErrorId}
                  lang={getMessageLocale(locale, positionsError)}
                  role="alert"
                  className="tw-flex tw-items-center tw-gap-x-2 tw-pt-1.5"
                >
                  <svg
                    className="tw-size-5 tw-flex-shrink-0 tw-text-error"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M12 8V12M12 16H12.01M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="tw-text-xs tw-font-medium tw-text-error">
                    {t(locale, positionsError, {
                      min: formatInteger(locale, MIN_WINNING_POSITION),
                      max: formatInteger(locale, MAX_WINNING_POSITION),
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="tw-relative tw-z-50 tw-flex tw-justify-end tw-gap-x-3">
          <Button variant="secondary" size="md" onClick={onCancel}>
            {t(locale, "waves.create.actions.cancel")}
          </Button>
          <Button variant="primary" size="md" onClick={onSubmit}>
            {t(locale, "waves.create.actions.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
