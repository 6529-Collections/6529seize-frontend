import { useId, useState, type ReactNode } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import {
  ChevronDownIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import useLocalPreference from "@/hooks/useLocalPreference";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import {
  getLaunchAutomationHelpSchedule,
  getLaunchHelpClock,
} from "./launchAutomationHelpSchedule";

type TimeDisplay = "local" | "UTC";
type HelpSchedule = ReturnType<typeof getLaunchAutomationHelpSchedule>;
type HelpClock = ReturnType<typeof getLaunchHelpClock>;
type HelpSection =
  | "timeline"
  | "prepare"
  | "retry"
  | "watch"
  | "pause"
  | "postMint";

const TIME_DISPLAY_KEY = "drop-forge.launch-help.time-display";
const isTimeDisplay = (value: unknown) => value === "local" || value === "UTC";
const phaseLabels = {
  phase0: "dropForge.settings.helpPhase0",
  phase1: "dropForge.settings.helpPhase1",
  phase2: "dropForge.settings.helpPhase2",
  public: "dropForge.settings.helpPublic",
} as const;

function MintWatchInfo({ locale }: { readonly locale: SupportedLocale }) {
  return (
    <Popover className="tw-inline-flex tw-shrink-0">
      <PopoverButton
        aria-label={t(locale, "dropForge.settings.helpWatchInfo")}
        className="tw-inline-flex tw-size-7 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        <InformationCircleIcon className="tw-size-4" aria-hidden="true" />
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: "bottom end", gap: 4, padding: "1.75rem" }}
        className="tailwind-scope tw-z-[1102] tw-box-border tw-w-[min(18.75rem,calc(100vw-3.5rem))] tw-whitespace-normal tw-break-words tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-3 tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-200 tw-shadow-xl"
      >
        {t(locale, "dropForge.settings.helpWatchDefinition")}
      </PopoverPanel>
    </Popover>
  );
}

function ScheduleTime({
  instant,
  clock,
}: {
  readonly instant: Date;
  readonly clock: HelpClock;
}) {
  return <time dateTime={instant.toISOString()}>{clock.time(instant)}</time>;
}

function FirstAttempt({
  row,
  clock,
  locale,
}: {
  readonly row: HelpSchedule["rows"][number];
  readonly clock: HelpClock;
  readonly locale: SupportedLocale;
}) {
  if (row.firstAttempt === null)
    return t(locale, "dropForge.settings.helpLaunchAccepted");
  if (row.id === "public") {
    return t(locale, "dropForge.settings.helpAfter", {
      time: clock.time(row.firstAttempt),
    });
  }
  return <ScheduleTime instant={row.firstAttempt} clock={clock} />;
}

function Timeline({
  locale,
  schedule,
  clock,
}: {
  readonly locale: SupportedLocale;
  readonly schedule: HelpSchedule;
  readonly clock: HelpClock;
}) {
  const cell = "tw-px-1.5 tw-py-2 tw-align-middle sm:tw-px-2.5";
  return (
    <>
      <section
        aria-label={t(locale, "dropForge.settings.helpTimeline")}
        tabIndex={0 /* NOSONAR: keyboard access for the scrollable timeline */}
        className="tw-overflow-x-auto focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
      >
        <table className="tw-w-full tw-border-collapse tw-whitespace-nowrap tw-text-left tw-text-xs tw-tabular-nums sm:tw-text-sm">
          <caption className="tw-pb-2 tw-text-left tw-text-xs tw-text-iron-400">
            {t(locale, "dropForge.settings.helpMintDay", {
              date: clock.mintDay,
            })}
          </caption>
          <thead className="tw-bg-iron-900 tw-text-iron-100">
            <tr>
              <th className={cell} scope="col">
                {t(locale, "dropForge.settings.helpMintPhase")}
              </th>
              <th className={cell} scope="col">
                {t(locale, "dropForge.settings.helpFirstAttempt")}
              </th>
              <th className={cell} scope="col">
                {t(locale, "dropForge.settings.helpMintOpens")}
              </th>
              <th className={cell} scope="col">
                <span className="tw-inline-flex tw-items-center">
                  {t(locale, "dropForge.settings.helpWatchLabel")}
                  <MintWatchInfo locale={locale} />
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="tw-divide-y tw-divide-iron-800">
            {schedule.rows.map((row) => (
              <tr key={row.id}>
                <th className={cell} scope="row">
                  {t(locale, phaseLabels[row.id])}
                </th>
                <td className={cell}>
                  <FirstAttempt row={row} locale={locale} clock={clock} />
                </td>
                <td className={cell}>
                  {row.mint === null ? (
                    t(locale, "dropForge.settings.helpPublicLive")
                  ) : (
                    <ScheduleTime instant={row.mint} clock={clock} />
                  )}
                </td>
                <td className={clsx(cell, "tw-text-primary-300")}>
                  <ScheduleTime instant={row.watch} clock={clock} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-iron-400">
        {t(locale, "dropForge.settings.helpScheduledTimes")}
      </p>
    </>
  );
}

function HelpParagraphs({
  paragraphs,
}: {
  readonly paragraphs: readonly string[];
}) {
  return paragraphs.map((paragraph) => (
    <p key={paragraph} className="tw-m-0">
      {paragraph}
    </p>
  ));
}

export default function LaunchAutomationHelpContent({
  locale,
}: {
  readonly locale: SupportedLocale;
}) {
  const id = useId();
  const [section, setSection] = useState<HelpSection | null>(null);
  const [schedule] = useState(getLaunchAutomationHelpSchedule);
  const [timeDisplay, setTimeDisplay] = useLocalPreference<TimeDisplay>(
    TIME_DISPLAY_KEY,
    "local",
    isTimeDisplay
  );
  const clock = getLaunchHelpClock(
    locale,
    schedule.mintStart,
    timeDisplay === "UTC" ? "UTC" : undefined
  );
  const topics: readonly {
    readonly key: HelpSection;
    readonly label: string;
    readonly content: ReactNode;
  }[] = [
    {
      key: "timeline",
      label: t(locale, "dropForge.settings.helpTimeline"),
      content: <Timeline locale={locale} schedule={schedule} clock={clock} />,
    },
    {
      key: "prepare",
      label: t(locale, "dropForge.settings.helpPrepareTitle"),
      content: (
        <HelpParagraphs
          paragraphs={[
            t(locale, "dropForge.settings.helpPreparation"),
            t(locale, "dropForge.settings.helpStart"),
            t(locale, "dropForge.settings.helpReset"),
          ]}
        />
      ),
    },
    {
      key: "retry",
      label: t(locale, "dropForge.settings.helpRetryTitle"),
      content: (
        <HelpParagraphs
          paragraphs={[
            t(locale, "dropForge.settings.helpRetry", {
              time: clock.time(schedule.walletRetryAt),
            }),
            t(locale, "dropForge.settings.helpRetryNow"),
          ]}
        />
      ),
    },
    {
      key: "watch",
      label: t(locale, "dropForge.settings.helpOpsTitle"),
      content: (
        <HelpParagraphs
          paragraphs={[
            t(locale, "dropForge.settings.helpWatchChecks", {
              time: clock.time(schedule.rows[3].watch),
            }),
            t(locale, "dropForge.settings.helpOps"),
          ]}
        />
      ),
    },
    {
      key: "pause",
      label: t(locale, "dropForge.settings.helpPauseTitle"),
      content: (
        <HelpParagraphs
          paragraphs={[t(locale, "dropForge.settings.helpLaunch")]}
        />
      ),
    },
    {
      key: "postMint",
      label: t(locale, "dropForge.settings.helpTimingTitle"),
      content: (
        <HelpParagraphs
          paragraphs={[
            t(locale, "dropForge.settings.helpTiming", {
              time: clock.time(schedule.postMintAt, true),
            }),
            t(locale, "dropForge.settings.helpPayment"),
          ]}
        />
      ),
    },
  ];
  const timeLabels = {
    local: t(locale, "dropForge.settings.helpLocalTime"),
    UTC: t(locale, "dropForge.settings.helpUtc"),
  };

  return (
    <div className="tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain tw-px-4 tw-pb-2 sm:tw-px-6">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-3">
        <fieldset className="tw-m-0 tw-inline-flex tw-min-w-0 tw-gap-0.5 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-p-0.5">
          <legend className="tw-sr-only">
            {t(locale, "dropForge.settings.helpTimeDisplay")}
          </legend>
          {(["local", "UTC"] as const).map((display) => (
            <button
              key={display}
              type="button"
              aria-pressed={display === timeDisplay}
              onClick={() => setTimeDisplay(display)}
              className={clsx(
                "any-pointer-coarse:tw-min-h-11 tw-min-h-9 tw-rounded-md tw-border tw-border-solid tw-px-3 tw-text-xs tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400",
                display === timeDisplay
                  ? "tw-border-iron-650 tw-bg-iron-800 tw-text-iron-50"
                  : "tw-border-transparent tw-bg-transparent tw-text-iron-400"
              )}
            >
              {timeLabels[display]}
            </button>
          ))}
        </fieldset>
        {timeDisplay === "local" && (
          <output className="tw-text-xs tw-tabular-nums tw-text-iron-400">
            {clock.offset}
          </output>
        )}
      </div>
      <div className="tw-divide-y tw-divide-iron-800">
        {topics.map(({ key, label, content }) => (
          <section key={key}>
            <h3 className="tw-m-0">
              <button
                type="button"
                aria-expanded={section === key}
                aria-controls={`${id}-${key}`}
                onClick={() => setSection(section === key ? null : key)}
                className="tw-flex tw-min-h-11 tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-border-0 tw-bg-transparent tw-px-0 tw-py-2 tw-text-left tw-text-sm tw-font-semibold tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
              >
                {label}
                <ChevronDownIcon
                  aria-hidden="true"
                  className={clsx(
                    "tw-size-4 tw-shrink-0 tw-text-iron-400",
                    section === key && "tw-rotate-180"
                  )}
                />
              </button>
            </h3>
            <div
              id={`${id}-${key}`}
              hidden={section !== key}
              className="tw-space-y-2 tw-pb-3 tw-text-sm tw-leading-5 tw-text-iron-300"
            >
              {section === key && content}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
