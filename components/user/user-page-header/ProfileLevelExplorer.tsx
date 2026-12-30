import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import type { LevelChart } from "./ProfileLevelScale";
import {
  CheckIcon,
  ChevronDownIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { lastExactLevel } from "./profileChartModel";
import ProfileLevelSteps from "./ProfileLevelSteps";
import styles from "./ProfileLevelSteps.module.css";

const link =
  "tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] tw-font-medium tw-text-primary-300 hover:tw-underline touch-only:tw-min-h-11 focus-visible:tw-outline focus-visible:tw-outline-primary-300";
const move =
  "tw-size-9 tw-shrink-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 touch-only:tw-size-11 tw-bg-transparent tw-p-0 tw-text-lg tw-text-iron-200 hover:tw-bg-iron-900 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-cursor-default disabled:tw-opacity-50";

function focusPicker(input: HTMLInputElement | null) {
  if (!input) return;
  input.focus({ preventScroll: true });
  input
    .closest("[data-level-explorer]")
    ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  input.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function LevelBar({
  level,
  pick,
  progress,
  share,
}: Pick<LevelChart, "level" | "progress" | "share"> & {
  readonly pick: number;
}) {
  const next = pick === level + 1;
  return (
    <div
      aria-hidden="true"
      data-level-comparison-bar=""
      className="tw-my-2 tw-h-2 tw-overflow-hidden tw-rounded-full tw-bg-white/[0.12]"
    >
      {pick <= level && (
        <div
          className={
            pick === level
              ? "tw-h-full tw-bg-[#72ecd2]"
              : "tw-h-full tw-bg-[#2f6f63]"
          }
        />
      )}
      {next && (
        <div
          className="tw-flex tw-h-full tw-gap-0.5 tw-overflow-hidden tw-rounded-full"
          style={{ width: `${progress * 100}%` }}
        >
          {share === null && <span className="tw-w-full tw-bg-iron-100" />}
          {share !== null && share > 0 && (
            <span
              className="tw-min-w-[3px] tw-bg-[#72ecd2]"
              style={{ flex: share }}
            />
          )}
          {share !== null && share < 1 && (
            <span
              className="tw-min-w-[3px] tw-bg-[#c1a5ff]"
              style={{ flex: 1 - share }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function SelectedLevel({
  pick,
  level,
  score,
  progress,
  share,
  sliding,
  inSheet = false,
}: LevelChart & {
  readonly pick: number;
  readonly sliding: boolean;
  readonly inSheet?: boolean;
}) {
  const locale = useBrowserLocale();
  const target = threshold(pick)!;
  const distance = score - target;
  const value = (text: string) => (
    <bdi
      key="count"
      className="tw-whitespace-nowrap tw-font-medium tw-text-iron-50"
    >
      {text}
    </bdi>
  );
  const distanceKey =
    distance < 0 ? "identityPage.scale.below" : "identityPage.scale.above";
  const difference =
    distance === 0
      ? t(locale, "identityPage.scale.matched")
      : tRich(locale, distanceKey, {
          count: value(formatInteger(locale, Math.abs(distance))),
        });
  return (
    <div
      aria-live={sliding ? "off" : "polite"}
      aria-atomic="true"
      className={inSheet ? undefined : "tw-mt-5"}
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3">
        <strong
          className={
            inSheet
              ? "tw-text-xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
              : "tw-text-sm tw-font-semibold tw-text-iron-50"
          }
        >
          {t(locale, "identityPage.ring.captionLevel", {
            level: formatInteger(locale, pick),
          })}
        </strong>{" "}
        <span className="tw-max-w-full">
          {tRich(locale, "identityPage.scale.score", {
            score: value(formatInteger(locale, target)),
          })}
        </span>
      </div>
      <LevelBar level={level} pick={pick} progress={progress} share={share} />
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3 tw-gap-y-1">
        <span>
          {distance >= 0 && (
            <CheckIcon
              aria-hidden="true"
              className="tw-me-1 tw-inline tw-size-3.5 tw-stroke-2 tw-align-[-2px] tw-text-[#72ecd2]"
            />
          )}
          {difference}
        </span>
        <span>
          {tRich(locale, "identityPage.scale.cost", {
            count: value(formatInteger(locale, levelCost(pick))),
            level: formatInteger(locale, pick - 1),
          })}
        </span>
      </div>
    </div>
  );
}

function LevelHelp({ inSheet = false }: { readonly inSheet?: boolean }) {
  const locale = useBrowserLocale();
  return (
    <details
      className={
        inSheet
          ? styles["disclosure"]
          : "tw-group tw-min-w-0 tw-text-[13px] tw-leading-5 tw-text-iron-400"
      }
    >
      <summary
        className={
          inSheet
            ? undefined
            : "tw-inline-flex tw-min-h-8 tw-cursor-pointer tw-list-none tw-items-center tw-gap-2 tw-font-normal tw-text-iron-400 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-min-h-11 [&::-webkit-details-marker]:tw-hidden"
        }
      >
        {!inSheet && (
          <InformationCircleIcon aria-hidden="true" className="tw-size-4" />
        )}
        {t(locale, "identityPage.scale.comparisonHelp")}
        <ChevronDownIcon
          aria-hidden="true"
          className={
            inSheet
              ? styles["chevron"]
              : "tw-size-3.5 tw-stroke-2 group-open:tw-rotate-180"
          }
        />
      </summary>
      <p className="tw-m-0 tw-max-w-prose tw-py-1.5">
        {tRich(locale, "identityPage.scale.comparisonMeasures", {
          per: (
            <strong key="per" className="tw-font-semibold tw-text-iron-50">
              {t(locale, "identityPage.scale.per")}
            </strong>
          ),
          total: (
            <strong key="total" className="tw-font-semibold tw-text-iron-50">
              {t(locale, "identityPage.scale.total")}
            </strong>
          ),
        })}
      </p>
      <p className="tw-m-0 tw-max-w-prose tw-py-1.5">
        {t(locale, "identityPage.scale.unlimited")}
      </p>
    </details>
  );
}

function LevelPicker({
  ref,
  pick,
  onChange,
  onSliding,
  inSheet = false,
}: {
  readonly ref?: Ref<HTMLInputElement>;
  readonly pick: number;
  readonly onChange: (level: number) => void;
  readonly onSliding: (sliding: boolean) => void;
  readonly inSheet?: boolean;
}) {
  const locale = useBrowserLocale();
  const label = t(locale, "identityPage.scale.detail", {
    level: formatInteger(locale, pick),
    score: formatInteger(locale, threshold(pick)),
  });
  function step(next: number, button: HTMLButtonElement) {
    if (!inSheet) button.focus({ preventScroll: true });
    onChange(next);
  }
  return (
    <div
      className={`tw-flex tw-items-center tw-gap-x-3.5 ${inSheet ? "tw-mt-2" : "tw-mt-3"}`}
    >
      <button
        className={inSheet ? `${move} !tw-size-11` : move}
        type="button"
        aria-label={t(locale, "identityPage.scale.previous")}
        disabled={pick === 1}
        onClick={(event) => step(pick - 1, event.currentTarget)}
      >
        −
      </button>
      <input
        ref={ref}
        type="range"
        style={
          {
            "--progress": `${((pick - 1) / (lastExactLevel - 1)) * 100}%`,
          } as CSSProperties
        }
        aria-label={t(locale, "identityPage.scale.select")}
        aria-valuetext={label}
        onFocus={() => onSliding(true)}
        onBlur={() => onSliding(false)}
        min={1}
        max={lastExactLevel}
        value={pick}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className={styles["slider"]}
      />
      <button
        className={inSheet ? `${move} !tw-size-11` : move}
        type="button"
        aria-label={t(locale, "identityPage.scale.next")}
        disabled={pick === lastExactLevel}
        onClick={(event) => step(pick + 1, event.currentTarget)}
      >
        +
      </button>
    </div>
  );
}

function LevelRuleText({
  pick,
  inSheet = false,
}: {
  readonly pick: number;
  readonly inSheet?: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <p
      className={`tw-text-pretty tw-text-[13px] tw-leading-5 tw-text-iron-400 ${inSheet ? "tw-mb-3 tw-mt-2.5" : "tw-mb-0 tw-mt-4"}`}
    >
      {t(locale, "identityPage.scale.rule")}
      {pick === lastExactLevel && (
        <>
          {" "}
          {t(locale, "identityPage.scale.precisionLimit", {
            level: formatInteger(locale, lastExactLevel),
          })}
        </>
      )}
    </p>
  );
}

function LevelRules({
  pick,
  children,
}: {
  readonly pick: number;
  readonly children?: ReactNode;
}) {
  return (
    <>
      <LevelRuleText pick={pick} />
      <div className="tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4">
        <LevelHelp />
        {children}
      </div>
    </>
  );
}

export function ProfileLevelComparison({
  level,
  score,
  pick,
  center,
  share,
  progress,
  onChoose,
  children,
  onPickRow,
}: LevelChart & {
  readonly pick: number;
  readonly center: number;
  readonly onChoose: (value: number) => void;
  readonly children: ReactNode;
  readonly onPickRow: (value: number) => void;
}) {
  const locale = useBrowserLocale();
  const [sliding, setSliding] = useState(false);
  return (
    <div
      role="group"
      aria-label={t(locale, "identityPage.scale.explore")}
      data-level-explorer=""
      className="tw-min-w-0 tw-bg-iron-950 tw-text-[13px] tw-proportional-nums tw-leading-5 tw-text-iron-400 [overflow-wrap:anywhere]"
    >
      <SelectedLevel
        inSheet
        level={level}
        pick={pick}
        score={score}
        progress={progress}
        share={share}
        sliding={sliding}
      />
      {children}
      <LevelPicker
        pick={pick}
        onChange={onChoose}
        onSliding={setSliding}
        inSheet
      />
      <div className="tw-mt-5">
        <ProfileLevelSteps
          inSheet
          level={level}
          center={center}
          pick={pick}
          onPick={onPickRow}
        >
          <LevelRuleText pick={pick} inSheet />
        </ProfileLevelSteps>
        <LevelHelp inSheet />
      </div>
    </div>
  );
}

export default function ProfileLevelExplorer({
  id,
  level,
  score,
  share,
  progress,
  initial,
  onClose,
}: LevelChart & {
  readonly id: string;
  readonly initial: number;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const [{ pick, center }, setSelection] = useState({
    pick: initial,
    center: initial,
  });
  const [sliding, setSliding] = useState(false);
  const title = t(locale, "identityPage.scale.explore");
  const homeLevel = Math.max(1, level);
  const picker = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => focusPicker(picker.current), []);
  function choose(n: number) {
    if (n < 1 || n > lastExactLevel) return;
    setSelection({ pick: n, center: n });
  }
  return (
    <div
      role="group"
      aria-label={title}
      id={id}
      data-level-explorer=""
      className="tw-mb-4 tw-mt-[21px] tw-min-w-0 tw-scroll-mb-28 tw-scroll-mt-4 tw-rounded-xl tw-bg-iron-950 tw-p-6 tw-text-[13px] tw-proportional-nums tw-leading-5 tw-text-iron-400 tw-@container [overflow-wrap:anywhere] min-[1100px]:tw-mt-[34px]"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-3 @[48rem]:tw-grid-cols-2 @[48rem]:tw-gap-12 @[56rem]:tw-grid-cols-[minmax(0,1fr)_476px] @[56rem]:tw-gap-x-[89px]">
        <ProfileLevelSteps
          level={level}
          center={center}
          pick={pick}
          onPick={(to) => setSelection({ pick: to, center })}
        />
        <div className="tw-min-w-0">
          <div className="tw-flex tw-min-h-6 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
            <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50">
              {t(locale, "identityPage.scale.thresholds")}
            </h3>
            {pick !== homeLevel && (
              <button
                className="tw-min-h-6 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] tw-font-medium tw-text-primary-300 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:-tw-my-2.5 touch-only:tw-min-h-11"
                type="button"
                onClick={() => {
                  picker.current?.focus({ preventScroll: true });
                  choose(homeLevel);
                }}
              >
                {t(locale, "identityPage.scale.reset", {
                  level: formatInteger(locale, homeLevel),
                })}
              </button>
            )}
          </div>
          <LevelPicker
            ref={picker}
            pick={pick}
            onChange={choose}
            onSliding={setSliding}
          />
          <SelectedLevel
            level={level}
            pick={pick}
            score={score}
            progress={progress}
            share={share}
            sliding={sliding}
          />
          <LevelRules pick={pick}>
            <button
              className={link + " lg:tw-hidden"}
              type="button"
              onClick={onClose}
            >
              {t(locale, "identityPage.scale.dismiss")}
            </button>
          </LevelRules>
        </div>
      </div>
    </div>
  );
}
