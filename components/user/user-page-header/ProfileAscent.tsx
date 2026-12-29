import { useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { count, firstLevel, lastExactLevel } from "./profileChartModel";
import { ProfileLevelPlot } from "./ProfileLevelPlot";
import ProfileLevelTooltip from "./ProfileLevelTooltip";
import { levelPoints } from "./user-page-header.messages";
import styles from "./ProfileHeaderDetails.module.css";

const control =
  "tw-min-h-9 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-xs tw-font-semibold tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-opacity-50";

export default function ProfileAscent({
  level,
  score,
  share,
  gap,
  progress,
  onOpen,
  expanded,
  panel,
  preview = false,
  inSheet = false,
}: {
  readonly preview?: boolean;
  readonly inSheet?: boolean;
  readonly level: number;
  readonly score: number;
  readonly share: number | null;
  readonly gap: ReactNode;
  readonly progress: ReactNode;
  readonly onOpen: (source: HTMLButtonElement, pick: number) => void;
  readonly expanded: boolean;
  readonly panel: string;
}) {
  const locale = useBrowserLocale();
  const initial = { first: firstLevel(level), pick: level + 1 };
  const [{ first, pick }, setTarget] = useState(initial);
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
  function choose(next: number) {
    if (!Number.isInteger(next) || next < 1 || next > lastExactLevel) return;
    const inside = next >= first && next < first + count;
    setTarget({ pick: next, first: inside ? first : firstLevel(next) });
  }
  const fmt = (n: number) => formatInteger(locale, n);
  const inView = level >= first && level < first + count;
  const help = [
    t(
      locale,
      total
        ? "identityPage.scale.desktopTotalHint"
        : "identityPage.scale.stepHint"
    ),
    inView &&
      total &&
      t(locale, "identityPage.scale.actualScore", {
        level: fmt(level),
        score: fmt(score),
      }),
    inView &&
      share !== null &&
      t(locale, "identityPage.scale.colors", { level: fmt(level) }),
    t(locale, "identityPage.scale.selectedLevelHint"),
  ]
    .filter(Boolean)
    .join(" ");
  const amount = levelCost(pick);
  const signedCost = formatNumber(locale, amount, { signDisplay: "always" });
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
      preview={preview}
      help={help}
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
  if (preview) return plot;
  const move = (forward: boolean) => (
    <button
      type="button"
      className={clsx(
        control,
        "tw-shrink-0",
        inSheet ? "tw-min-w-9" : "tw-w-6 tw-min-w-0 !tw-px-0"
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
    >
      <InformationCircleIcon
        aria-hidden="true"
        className={`tw-block tw-size-6 tw-p-0.5 hover:tw-text-iron-100 ${inSheet ? "tw-text-iron-400" : "tw-text-iron-500"}`}
      />
    </ProfileLevelTooltip>
  );
  return (
    <>
      <div
        className={`tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-y-1 tw-font-semibold ${inSheet ? "tw-mt-6 tw-gap-x-1 tw-pb-1 tw-text-sm @[24rem]:tw-gap-2" : "tw-mt-[21px] tw-gap-x-[13px] tw-text-sm"}`}
      >
        <div
          className={clsx(
            "tw-contents tw-min-w-0 tw-flex-1 tw-flex-wrap tw-items-center tw-gap-y-0.5 @[24rem]:tw-flex",
            inSheet ? "tw-gap-x-3" : [styles["row"], styles["progress"]]
          )}
        >
          <span className="tw-w-full tw-font-normal tw-text-iron-400 @[24rem]:tw-w-auto">
            {gap}
          </span>
          {progress}
        </div>
        <div
          className={clsx(
            "tw-ms-auto tw-flex tw-min-w-0 tw-items-center tw-gap-1",
            inSheet && "@[24rem]:tw-gap-2"
          )}
        >
          {inSheet && info}
          <div ref={viewControls} className={styles["chartTabs"]}>
            <CommonTabs
              variant="sub-view"
              fill={false}
              filterLabel={viewLabel}
              items={views}
              activeItem={total}
              setSelected={setTotal}
            />
          </div>
          {!inSheet && info}
        </div>
      </div>
      <div
        id={panelId}
        className={inSheet ? undefined : "-tw-mx-[10px] tw-mt-2"}
        role="tabpanel"
        aria-label={activeView?.label}
      >
        {plot}
      </div>
      <div
        className={`tw-flex tw-items-center tw-gap-x-1 ${inSheet ? "tw-border-x-0 tw-border-y tw-border-solid tw-border-iron-800 tw-py-1" : "tw-mt-[5px]"}`}
      >
        {move(false)}
        <button
          type="button"
          className={
            control +
            " tw-min-w-0 tw-px-0" +
            (inSheet ? " tw-flex-1" : " !tw-text-sm !tw-text-iron-50")
          }
          aria-controls={expanded ? panel : undefined}
          aria-expanded={expanded}
          aria-describedby={`${panel}-interval`}
          onClick={(event) => onOpen(event.currentTarget, pick)}
        >
          <span
            className={`tw-flex tw-flex-wrap tw-items-baseline ${inSheet ? "tw-justify-between tw-gap-x-1" : "tw-gap-x-[13px]"}`}
          >
            <bdi>
              {t(locale, "identityPage.scale.transition", {
                start: fmt(pick - 1),
                end: fmt(pick),
              })}
            </bdi>
            <span
              className={
                inSheet
                  ? "tw-font-medium tw-text-iron-300"
                  : "tw-font-normal tw-text-iron-400"
              }
            >
              {tRich(locale, "identityPage.scale.stepSummary", {
                cost: (
                  <bdi key="cost">
                    {levelPoints(locale, amount, signedCost)}
                  </bdi>
                ),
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
      {(total || pick !== level + 1 || first !== initial.first) && (
        <button
          type="button"
          className={`${control} tw-ms-auto tw-mt-1 tw-block tw-font-medium tw-text-iron-300`}
          onClick={() => {
            setTarget(initial);
            setTotal(false);
            viewControls.current
              ?.querySelector("button")
              ?.focus({ preventScroll: true });
          }}
        >
          {t(locale, "identityPage.scale.home", { level: fmt(level) })}
        </button>
      )}
    </>
  );
}
