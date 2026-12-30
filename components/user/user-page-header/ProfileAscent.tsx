import { useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { count, firstLevel, lastExactLevel } from "./profileChartModel";
import type { LevelChart } from "./ProfileLevelScale";
import dynamic from "next/dynamic";
import { ProfileLevelPlot } from "./ProfileLevelPlot";
import ProfileLevelTooltip from "./ProfileLevelTooltip";
import {
  levelStepCost,
  SELECTED_LEVEL_HINT,
} from "./user-page-header.messages";

const ProfileLevelComparison = dynamic(
  () =>
    import("./ProfileLevelExplorer").then(
      (module) => module.ProfileLevelComparison
    ),
  { loading: () => <div aria-busy="true" className="tw-h-96" /> }
);

const control =
  "tw-min-h-9 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-xs tw-font-semibold tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-opacity-50";

type AscentProps = LevelChart & { readonly panel: string } & (
    | { readonly inSheet: true }
    | {
        readonly inSheet?: false;
        readonly comparisonToggle: ReactNode;
        readonly onOpen: (source: HTMLButtonElement, pick: number) => void;
        readonly expanded: boolean;
      }
  );

export default function ProfileAscent(props: AscentProps) {
  const { level, score, share, progress, panel, inSheet } = props;
  const locale = useBrowserLocale();
  const initial = {
    first: firstLevel(level),
    pick: level + 1,
    center: level + 1,
  };
  const [{ first, pick, center }, setTarget] = useState(initial);
  const viewControls = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(false);
  const viewLabel = t(locale, "identityPage.scale.view");
  const panelId = `${panel}-plot`;
  const views = [
    {
      key: "per",
      value: false,
      label: t(locale, "identityPage.scale.per"),
      panelId,
    },
    {
      key: "total",
      value: true,
      label: t(locale, "identityPage.scale.total"),
      panelId,
    },
  ];
  const activeView = views.find((view) => view.value === total);
  function choose(next: number, keepRows = false) {
    if (!Number.isInteger(next) || next < 1 || next > lastExactLevel) return;
    const inside = next >= first && next < first + count;
    setTarget({
      pick: next,
      first: inside ? first : firstLevel(next),
      center: keepRows ? center : next,
    });
  }
  const canReset =
    total ||
    pick !== initial.pick ||
    first !== initial.first ||
    center !== initial.center;
  function reset() {
    setTarget(initial);
    setTotal(false);
    viewControls.current
      ?.querySelector("button")
      ?.focus({ preventScroll: true });
  }
  const fmt = (n: number) => formatInteger(locale, n);
  const inView = level >= first && level < first + count;
  const chartDescription = [
    total
      ? t(locale, "identityPage.scale.desktopTotalHint")
      : t(locale, "identityPage.scale.stepHint"),
    inView &&
      total &&
      t(locale, "identityPage.scale.actualScore", {
        level: fmt(level),
        score: fmt(score),
      }),
    inView &&
      share !== null &&
      t(locale, "identityPage.scale.colors", { level: fmt(level) }),
  ]
    .filter(Boolean)
    .join(" ");
  const help = (
    <>
      {chartDescription} <span lang="en-US">{SELECTED_LEVEL_HINT}</span>
    </>
  );
  const amount = levelCost(pick);
  const target = fmt(threshold(pick)!);
  const step = t(locale, "identityPage.scale.step", {
    start: fmt(pick - 1),
    end: fmt(pick),
    count: fmt(amount),
  });
  const interval = t(locale, "identityPage.scale.interval", {
    cost: step,
    start: fmt(threshold(pick - 1)!),
    end: target,
  });
  const plot = (
    <ProfileLevelPlot
      help={help}
      inSheet={!!inSheet}
      current={level}
      score={score}
      pick={pick}
      first={first}
      total={total}
      share={share}
      onPick={choose}
      valueText={interval}
    />
  );
  const move = (forward: boolean) => (
    <button
      type="button"
      className={clsx(
        control,
        "tw-w-6 tw-min-w-0 tw-shrink-0 !tw-px-0",
        forward ? "-tw-me-[9px]" : "-tw-ms-[9px]"
      )}
      aria-label={t(
        locale,
        forward ? "identityPage.scale.forward" : "identityPage.scale.backward"
      )}
      disabled={forward ? pick === lastExactLevel : pick === 1}
      onClick={() => choose(pick + (forward ? 1 : -1))}
    >
      <span
        aria-hidden="true"
        className="tw-inline-block tw-text-lg rtl:tw-rotate-180"
      >
        {forward ? "›" : "‹"}
      </span>
    </button>
  );
  const info = (
    <ProfileLevelTooltip
      label={t(locale, "identityPage.scale.chartHelp")}
      content={help}
      place={inSheet ? "bottom-end" : "top"}
    >
      <InformationCircleIcon
        aria-hidden="true"
        className={`tw-block tw-size-6 tw-p-0.5 hover:tw-text-iron-100 ${inSheet ? "tw-text-iron-400" : "tw-text-iron-500"}`}
      />
    </ProfileLevelTooltip>
  );
  const tabs = (
    <div
      ref={viewControls}
      className={inSheet ? "tw-max-w-[50%] tw-shrink-0" : "tw-min-w-0"}
    >
      <CommonTabs
        variant="sub-view"
        fill={false}
        filterLabel={viewLabel}
        items={views}
        activeItem={total}
        setSelected={setTotal}
      />
    </div>
  );
  const graph = (
    <div
      id={panelId}
      className={clsx(
        "-tw-mx-[10px]",
        inSheet ? "tw-mt-2" : "tw-mt-2 min-[1100px]:tw-mt-4"
      )}
      role="tabpanel"
      aria-label={activeView?.label}
    >
      {plot}
    </div>
  );
  const resetLabel = t(locale, "identityPage.scale.home", {
    level: fmt(level),
  });
  if (props.inSheet) {
    const homeLevel = Math.max(1, level);
    function backToLevel() {
      setTarget({ first: initial.first, pick: homeLevel, center: homeLevel });
      viewControls.current
        ?.querySelector<HTMLButtonElement>('[aria-selected="true"]')
        ?.focus({ preventScroll: true });
    }
    return (
      <ProfileLevelComparison
        level={level}
        score={score}
        pick={pick}
        center={center}
        share={share}
        progress={progress}
        onChoose={choose}
        onPickRow={(to) => choose(to, true)}
      >
        <div className="tw-mt-6 tw-flex tw-items-center tw-gap-x-3 max-[359px]:tw-gap-x-1">
          {tabs}
          <div className="tw-ms-auto tw-flex tw-min-w-0 tw-items-center">
            {pick !== homeLevel && (
              <button
                type="button"
                onClick={backToLevel}
                className="tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] tw-font-medium tw-leading-4 tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
              >
                {t(locale, "identityPage.scale.reset", {
                  level: fmt(homeLevel),
                })}
              </button>
            )}
          </div>
          {info}
        </div>
        {graph}
      </ProfileLevelComparison>
    );
  }
  const { expanded, onOpen } = props;
  return (
    <>
      <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.12] tw-pt-4">
        <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-2">
          {tabs}
          {info}
        </div>
        <div className="tw-ms-auto tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-x-4">
          {canReset && (
            <button
              type="button"
              className={`${control} !tw-px-0 tw-font-medium tw-text-iron-300`}
              onClick={reset}
            >
              {resetLabel}
            </button>
          )}
          {props.comparisonToggle}
        </div>
      </div>
      {graph}
      <div className="tw-mt-[5px] tw-flex tw-items-center tw-justify-between tw-gap-x-1">
        {move(false)}
        <button
          type="button"
          className="tw-min-h-9 tw-min-w-0 tw-flex-1 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-[13px] tw-font-medium tw-text-iron-300 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
          aria-controls={expanded ? panel : undefined}
          aria-expanded={expanded}
          aria-describedby={`${panel}-interval`}
          onClick={(event) => onOpen(event.currentTarget, pick)}
        >
          <span className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-[13px]">
            <bdi>
              {t(locale, "identityPage.scale.transition", {
                start: fmt(pick - 1),
                end: fmt(pick),
              })}
            </bdi>
            <span className="tw-ms-auto tw-text-end tw-font-normal tw-text-iron-400">
              {tRich(locale, "identityPage.scale.stepSummary", {
                cost: <bdi key="cost">{levelStepCost(locale, amount)}</bdi>,
                threshold: <bdi key="threshold">{target}</bdi>,
              })}
            </span>
          </span>
        </button>
        <span hidden id={`${panel}-interval`}>
          {interval}
        </span>
        {move(true)}
      </div>
    </>
  );
}
