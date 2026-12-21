import { useRef, useState } from "react";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { count, firstLevel, lastExactLevel } from "./profileChartModel";
import { ProfileLevelPlot } from "./ProfileLevelPlot";
import ProfileLevelTooltip from "./ProfileLevelTooltip";

const control =
  "tw-min-h-9 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-xs tw-font-semibold tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-opacity-50";

export default function ProfileAscent({
  desktopLayout,
  level,
  score,
  share,
  gap,
  onOpen,
  expanded,
  panel,
}: {
  readonly desktopLayout: boolean;
  readonly level: number;
  readonly score: number;
  readonly share: number | null;
  readonly gap: string;
  readonly onOpen: (source: HTMLButtonElement, pick: number) => void;
  readonly expanded: boolean;
  readonly panel: string;
}) {
  const locale = useBrowserLocale();
  const initial = { first: firstLevel(level), pick: level + 1 };
  const [{ first, pick }, setTarget] = useState(initial);
  const viewControls = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(false);
  const desktopViewport = useMediaQuery("(min-width: 1024px)");
  const showTabs = desktopLayout && desktopViewport;
  const viewLabel = t(locale, "identityPage.scale.view");
  const panelId = showTabs ? `${panel}-plot` : undefined;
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
      total ? "identityPage.scale.totalHint" : "identityPage.scale.stepHint"
    ),
    inView &&
      total &&
      t(locale, "identityPage.scale.actual", { level: fmt(level) }),
    inView &&
      share !== null &&
      t(locale, "identityPage.scale.colors", { level: fmt(level) }),
  ]
    .filter(Boolean)
    .join(" ");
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
  const move = (forward: boolean) => (
    <button
      type="button"
      className={control + " tw-min-w-9 tw-shrink-0"}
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
  return (
    <>
      <div className="tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2 tw-text-sm tw-font-semibold">
        <span
          className={
            desktopLayout
              ? "lg:tw-inline-flex lg:tw-items-center lg:tw-gap-1"
              : ""
          }
        >
          <span className="tw-text-[#72ecd2]">{gap}</span>
          {desktopLayout && (
            <ProfileLevelTooltip label={viewLabel} content={help}>
              <InformationCircleIcon
                aria-hidden="true"
                className="tw-block tw-size-6 tw-p-0.5 tw-text-iron-400 hover:tw-text-iron-100"
              />
            </ProfileLevelTooltip>
          )}
        </span>
        <div ref={viewControls} className="tw-min-w-0">
          {showTabs ? (
            <CommonTabs
              variant="connected"
              connectedSize="xs"
              fill={false}
              filterLabel={viewLabel}
              items={views}
              activeItem={total}
              setSelected={setTotal}
            />
          ) : (
            <div
              role="group"
              aria-label={viewLabel}
              className="tw-flex tw-rounded-lg tw-bg-iron-900 tw-p-0.5"
            >
              {views.map(({ key, value, label }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={value === total}
                  onClick={() => setTotal(value)}
                  className={
                    control +
                    " aria-pressed:tw-bg-iron-700 aria-pressed:tw-text-white"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div
        id={panelId}
        role={showTabs ? "tabpanel" : undefined}
        aria-label={showTabs ? activeView?.label : undefined}
      >
        <ProfileLevelPlot
          desktopLayout={desktopLayout}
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
      </div>
      <div className="tw-flex tw-items-center tw-gap-x-1 tw-border-x-0 tw-border-y tw-border-solid tw-border-iron-800 tw-py-1">
        {move(false)}
        <button
          type="button"
          className={control + " tw-min-w-0 tw-flex-1 tw-px-0"}
          aria-controls={expanded ? panel : undefined}
          aria-expanded={expanded}
          aria-describedby={`${panel}-interval`}
          onClick={(event) => onOpen(event.currentTarget, pick)}
        >
          <span className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-1">
            <bdi>
              {t(locale, "identityPage.scale.transition", {
                start: fmt(pick - 1),
                end: fmt(pick),
              })}
            </bdi>
            <span>
              {tRich(locale, "identityPage.scale.stepSummary", {
                cost: (
                  <bdi key="cost">
                    {formatNumber(locale, amount, { signDisplay: "always" })}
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
          className={`${control} ${desktopLayout ? "lg:tw-ms-auto lg:tw-block lg:tw-pe-0" : ""}`}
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
