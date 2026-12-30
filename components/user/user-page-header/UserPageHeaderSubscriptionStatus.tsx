"use client";

import EthereumIcon from "@/components/user/utils/icons/EthereumIcon";
import ButtonLink from "@/components/utils/button/ButtonLink";
import {
  getProfileSubscriptionsHref,
  navigateToSubscriptionSection,
} from "@/components/user/subscriptions/subscriptionNavigation";
import {
  formatSubscriptionCoverageDate,
  getSubscriptionCoverageActionLabel,
  getSubscriptionCoverageAnchor,
  getDisplayedSubscriptionCoverageStatus,
  getSubscriptionCoveragePresentation,
  isSubscriptionCoverageFundedToForecastEnd,
  type SubscriptionCoverageTone,
} from "@/components/user/subscriptions/coverage/subscriptionCoverage.helpers";
import { useSubscriptionCoverage } from "@/components/user/subscriptions/coverage/useSubscriptionCoverage";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ApiSubscriptionCoverageStatus } from "@/generated/models/ApiSubscriptionCoverageStatus";
import { buildTooltipId } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ClockIcon,
  MinusCircleIcon,
  PlusCircleIcon,
  QuestionMarkCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import Link from "next/link";
import {
  useCallback,
  useId,
  useState,
  type ComponentType,
  type ReactNode,
  type RefCallback,
  type SVGProps,
} from "react";
import ProfileHeaderTooltipContent from "./ProfileHeaderTooltipContent";
import {
  PROFILE_HEADER_ROW_ACTION_CLASS,
  PROFILE_MOBILE_OWNER_ACTION_CLASS,
  USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS,
  USER_PAGE_HEADER_SURFACE_CLASS,
} from "./user-page-header-surface";

type StatusIcon = ComponentType<SVGProps<SVGSVGElement>>;

function SubscriptionEthIcon({ className }: Readonly<SVGProps<SVGSVGElement>>) {
  return (
    <span className={clsx("tw-inline-flex tw-flex-none", className)}>
      <EthereumIcon />
    </span>
  );
}

const STATUS_ICONS: Record<SubscriptionCoverageTone, StatusIcon> = {
  positive: CheckCircleIcon,
  caution: ClockIcon,
  danger: XCircleIcon,
  neutral: SubscriptionEthIcon,
};

const STATUS_ICON_CLASSES: Record<SubscriptionCoverageTone, string> = {
  positive: "tw-bg-emerald-400/10 tw-text-emerald-300 tw-ring-emerald-400/25",
  caution: "tw-bg-amber-300/10 tw-text-amber-200 tw-ring-amber-300/25",
  danger: "tw-bg-red-300/10 tw-text-red-200 tw-ring-red-300/30",
  neutral: "tw-bg-iron-800 tw-text-iron-300 tw-ring-iron-700",
};

const SUBSCRIPTIONS_TITLE_KEY = "subscriptions.coverage.header.title";
type SubscriptionStatusLayout = "card" | "button" | "compact";

const BUTTON_SIZE = `${PROFILE_HEADER_ROW_ACTION_CLASS} tw-min-w-0 tw-max-w-full tw-rounded-lg tw-px-2 tw-py-1 tw-text-xs tw-col-start-1 tw-row-start-1 max-sm:tw-min-h-11 sm:tw-py-px sm:tw-leading-[15px] lg:tw-px-3`;
const BUTTON_SPACE_CLASS = `${BUTTON_SIZE} tw-w-[12.5rem] tw-border tw-border-solid tw-border-transparent`;
const COMPACT_SIZE =
  "tw-col-start-1 tw-row-start-1 tw-min-h-9 tw-min-w-0 tw-max-w-full tw-gap-2 tw-px-2 tw-py-px tw-text-[13px] tw-font-medium tw-leading-4 sm:tw-px-3";
const COMPACT_TEXT_SPACE =
  "tw-pe-[9px] tw-ps-[33px] tw-text-[13px] tw-font-medium tw-leading-4 sm:tw-pe-[13px] sm:tw-ps-[37px]";
const STACKED_LABEL =
  "tw-invisible [overflow-wrap:anywhere] before:tw-static before:tw-block before:tw-content-[attr(data-title)] after:tw-static after:tw-content-[attr(data-label)]";

// Wrap the status as a unit. The divider sits in the column gap, outside the
// visible area when the status starts its own line.
const BUTTON_TEXT =
  "tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-3 tw-overflow-x-clip tw-whitespace-normal tw-text-start tw-font-medium tw-text-iron-50 [overflow-wrap:anywhere]";
const COVERAGE_STATES = Object.values(ApiSubscriptionCoverageStatus);

function isUrgentTopUp(status: ApiSubscriptionCoverageStatus) {
  return (
    status === ApiSubscriptionCoverageStatus.RunningLow ||
    status === ApiSubscriptionCoverageStatus.ActionRequired
  );
}

function buttonLabel(
  locale: SupportedLocale,
  status: ApiSubscriptionCoverageStatus
) {
  const { action, label } = getSubscriptionCoveragePresentation(locale, status);
  if (action === "manage" || (action === "top_up" && !isUrgentTopUp(status))) {
    return label;
  }
  const next = getSubscriptionCoverageActionLabel(locale, action, true);
  return action === "top_up" ? `${label}\u00a0· ${next}` : next;
}

// Measure the status independently so the link can shrink to its wider line.
// Desktop reserves height for every status while coverage loads.
function SubscriptionButtonSlot({
  children,
  locale,
  measure,
}: Readonly<{
  children: ReactNode;
  locale: SupportedLocale;
  measure?: {
    status: ApiSubscriptionCoverageStatus;
    ref: RefCallback<HTMLSpanElement>;
    compact: boolean;
  };
}>) {
  const title = t(locale, SUBSCRIPTIONS_TITLE_KEY);
  const states = measure?.compact ? [measure.status] : COVERAGE_STATES;
  const slot = (
    <div
      className={clsx(
        "tw-grid tw-min-w-0 tw-grid-cols-1",
        measure?.compact
          ? "tw-justify-items-end [contain:inline-size]"
          : "tw-justify-items-start max-sm:tw-col-span-full max-sm:tw-row-start-3 sm:tw-justify-items-end"
      )}
    >
      <div
        aria-hidden="true"
        className={clsx(
          measure?.compact ? COMPACT_SIZE : `${BUTTON_SIZE} tw-gap-x-1.5`,
          "tw-invisible tw-flex tw-border tw-border-solid tw-border-transparent"
        )}
      >
        <span className="tw-size-4 tw-shrink-0" />
        <span className="tw-grid tw-min-w-0 tw-grid-cols-1">
          {states.map((state) => (
            <span
              key={state}
              ref={measure?.status === state ? measure.ref : undefined}
              data-title={title}
              data-label={buttonLabel(locale, state)}
              className={clsx(
                BUTTON_TEXT,
                "tw-col-start-1 tw-row-start-1 tw-self-start before:tw-static before:tw-content-[attr(data-title)] after:tw-static after:tw-content-[attr(data-label)]"
              )}
            />
          ))}
        </span>
      </div>
      {children}
    </div>
  );
  if (!measure?.compact) return slot;

  // Keep the controls beside the avatar whenever the two-line button fits.
  // Give the link any spare width before deciding whether to wrap.
  return (
    <div className="tw-grid tw-min-w-0 tw-grow tw-grid-cols-1">
      <span
        aria-hidden="true"
        data-title={title}
        data-label={buttonLabel(locale, measure.status)}
        className={clsx(
          COMPACT_TEXT_SPACE,
          STACKED_LABEL,
          "tw-h-0 tw-overflow-hidden"
        )}
      />
      {slot}
    </div>
  );
}

function SubscriptionStatusIcon({
  tone,
}: Readonly<{ tone: SubscriptionCoverageTone }>) {
  const Icon = STATUS_ICONS[tone];

  return (
    <span
      aria-hidden="true"
      className={clsx(
        "tw-inline-flex tw-size-6 tw-flex-none tw-items-center tw-justify-center tw-rounded-full tw-ring-1",
        STATUS_ICON_CLASSES[tone]
      )}
    >
      <Icon className="tw-size-3.5" />
    </span>
  );
}

function SubscriptionLoading({
  layout,
  locale,
}: Readonly<{
  layout: SubscriptionStatusLayout;
  locale: SupportedLocale;
}>) {
  const label = t(locale, "subscriptions.coverage.loading");
  if (layout === "compact") {
    return (
      <div
        role="status"
        aria-label={label}
        className={clsx(
          COMPACT_TEXT_SPACE,
          "tw-grid tw-min-h-9 tw-min-w-0 tw-grid-cols-1 tw-rounded-lg tw-bg-iron-900 tw-py-0.5 motion-safe:tw-animate-pulse"
        )}
      >
        {COVERAGE_STATES.map((state) => (
          <span
            key={state}
            aria-hidden="true"
            data-title={t(locale, SUBSCRIPTIONS_TITLE_KEY)}
            data-label={buttonLabel(locale, state)}
            className={clsx(STACKED_LABEL, "tw-col-start-1 tw-row-start-1")}
          />
        ))}
      </div>
    );
  }
  if (layout === "button") {
    return (
      <SubscriptionButtonSlot locale={locale}>
        <div
          role="status"
          aria-label={label}
          className={clsx(
            BUTTON_SPACE_CLASS,
            "tw-bg-iron-900 motion-safe:tw-animate-pulse"
          )}
        />
      </SubscriptionButtonSlot>
    );
  }
  return (
    <div
      aria-label={label}
      className={clsx(
        "tw-min-h-14 tw-w-full tw-animate-pulse tw-rounded-xl tw-p-2.5 sm:tw-w-[22rem]",
        USER_PAGE_HEADER_SURFACE_CLASS
      )}
    >
      <div className="tw-h-3.5 tw-w-40 tw-rounded tw-bg-iron-700/80" />
      <div className="tw-mt-1.5 tw-h-3 tw-w-48 tw-rounded tw-bg-iron-800/90" />
    </div>
  );
}

// Reserve the loading footprint during hydration without showing purchasing UI.
function SubscriptionSpace({
  layout,
  locale,
}: Readonly<{ layout: SubscriptionStatusLayout; locale: SupportedLocale }>) {
  const space = (
    <div
      aria-hidden="true"
      data-testid="subscription-status-space"
      className={clsx(
        layout === "button" && BUTTON_SPACE_CLASS,
        layout === "compact" && "tw-h-9 tw-w-28",
        layout === "card" && "tw-min-h-14 tw-w-full sm:tw-w-[22rem]",
        "!tw-border-transparent"
      )}
    />
  );
  return layout === "button" ? (
    <SubscriptionButtonSlot locale={locale}>{space}</SubscriptionButtonSlot>
  ) : (
    space
  );
}

function SubscriptionUnknown({
  href,
  layout,
  locale,
}: Readonly<{
  href: string;
  layout: SubscriptionStatusLayout;
  locale: SupportedLocale;
}>) {
  const label = t(locale, "subscriptions.coverage.status.unknown");
  if (layout !== "card") {
    return (
      <SubscriptionButton
        compact={layout === "compact"}
        locale={locale}
        href={href}
        tone="neutral"
        secondaryLine={label}
        status={ApiSubscriptionCoverageStatus.Unknown}
        label={label}
        tooltipAction={getSubscriptionCoverageActionLabel(
          locale,
          "manage",
          true
        )}
      />
    );
  }
  return (
    <Link
      href={href}
      className={clsx(
        "tw-group tw-flex tw-min-h-14 tw-w-full tw-items-center tw-justify-between tw-gap-2 tw-rounded-xl tw-p-2.5 tw-text-left tw-no-underline tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 sm:tw-w-[22rem]",
        USER_PAGE_HEADER_SURFACE_CLASS,
        USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS
      )}
    >
      <span className="tw-min-w-0">
        <span className="tw-block tw-text-[13px] tw-font-medium tw-text-iron-100">
          {t(locale, SUBSCRIPTIONS_TITLE_KEY)}
        </span>
        <span className="tw-mt-0.5 tw-block tw-text-[11px] tw-text-iron-400">
          {label}
        </span>
      </span>
      <ArrowRightIcon
        className="tw-size-4 tw-flex-none tw-text-iron-400 tw-transition-colors"
        aria-hidden="true"
      />
    </Link>
  );
}

type SubscriptionCoveragePresentationProps = Readonly<{
  actionLabel: string;
  href: string;
  isUrgentTopUp: boolean;
  locale: SupportedLocale;
  secondaryLine: string;
  tone: SubscriptionCoverageTone;
}>;

function SubscriptionCard({
  actionLabel,
  href,
  isUrgentTopUp,
  locale,
  secondaryLine,
  tone,
}: SubscriptionCoveragePresentationProps) {
  return (
    <div
      className={clsx(
        "tw-flex tw-min-h-14 tw-w-full tw-items-center tw-gap-2 tw-rounded-xl tw-p-2.5 focus-within:tw-outline focus-within:tw-outline-2 focus-within:tw-outline-offset-2 focus-within:tw-outline-primary-400 sm:tw-w-[22rem]",
        USER_PAGE_HEADER_SURFACE_CLASS
      )}
    >
      <SubscriptionStatusIcon tone={tone} />
      <span className="tw-min-w-0 tw-flex-1">
        <span className="tw-block tw-truncate tw-text-[13px] tw-font-medium tw-text-iron-100">
          {t(locale, SUBSCRIPTIONS_TITLE_KEY)}
        </span>
        <span className="tw-mt-0.5 tw-block tw-text-[11px] tw-leading-4 tw-text-iron-400">
          {secondaryLine}
        </span>
      </span>
      <ButtonLink
        href={href}
        className={clsx(
          "tw-inline-flex tw-min-h-10 tw-flex-none tw-items-center tw-gap-1.5 tw-rounded-lg tw-px-2.5 tw-py-2 tw-text-xs tw-font-semibold tw-no-underline tw-transition-colors focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300",
          isUrgentTopUp
            ? "tw-bg-primary-500 tw-text-white desktop-hover:hover:tw-bg-primary-400"
            : "tw-text-iron-400 desktop-hover:hover:tw-bg-white/[0.05] desktop-hover:hover:tw-text-iron-100"
        )}
      >
        {actionLabel}
        <ArrowRightIcon className="tw-size-3.5" aria-hidden="true" />
      </ButtonLink>
    </div>
  );
}

const BUTTON_TONE: Record<SubscriptionCoverageTone, string> = {
  positive: "tw-text-emerald-300",
  caution: "tw-text-amber-200",
  danger: "tw-text-error",
  neutral: "tw-text-iron-400",
};

const BUTTON_ICONS: Record<ApiSubscriptionCoverageStatus, StatusIcon> = {
  [ApiSubscriptionCoverageStatus.Covered]: CheckCircleIcon,
  [ApiSubscriptionCoverageStatus.EarlyWarning]: ClockIcon,
  [ApiSubscriptionCoverageStatus.RunningLow]: ClockIcon,
  [ApiSubscriptionCoverageStatus.ActionRequired]: XCircleIcon,
  [ApiSubscriptionCoverageStatus.NotSetUp]: PlusCircleIcon,
  [ApiSubscriptionCoverageStatus.NoUpcomingSelections]: CalendarDaysIcon,
  [ApiSubscriptionCoverageStatus.NoCurrentEligibility]: MinusCircleIcon,
  [ApiSubscriptionCoverageStatus.Unknown]: QuestionMarkCircleIcon,
};

function SubscriptionButton({
  href,
  label,
  locale,
  secondaryLine,
  status,
  tone,
  tooltipAction,
  compact,
}: Readonly<{
  compact: boolean;
  href: string;
  label: string;
  locale: SupportedLocale;
  secondaryLine: string;
  status: ApiSubscriptionCoverageStatus;
  tone: SubscriptionCoverageTone;
  tooltipAction: string | null;
}>) {
  const id = buildTooltipId("profile-subscriptions", useId());
  const touch = useIsTouchDevice();
  const [tooltipKey, setTooltipKey] = useState(0);
  const Icon = BUTTON_ICONS[status];
  const title = t(locale, SUBSCRIPTIONS_TITLE_KEY);
  // Observe the available space in the sizing row, independent of the link.
  // Switching to a column then lets the link shrink to its wider line.
  const [stacked, setStacked] = useState(false);
  const measure = useCallback((element: HTMLSpanElement | null) => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const lineHeight = Number.parseFloat(
        getComputedStyle(element).lineHeight
      );
      setStacked(entry.contentRect.height > lineHeight * 1.5);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const icon = (
    <Icon
      className={clsx("tw-size-4 tw-shrink-0", BUTTON_TONE[tone])}
      aria-hidden="true"
    />
  );
  const text = (
    <span
      className={clsx(BUTTON_TEXT, stacked && "tw-flex-col !tw-items-start")}
    >
      <span>{title}</span>
      <span
        className={clsx(
          BUTTON_TONE[tone],
          "tw-relative before:tw-absolute before:tw-inset-y-0.5 before:-tw-start-1.5 before:tw-w-px before:tw-bg-iron-600 before:tw-content-['']"
        )}
      >
        {label}
      </span>
    </span>
  );
  const linkProps = {
    href,
    onNavigate: (event: { preventDefault: () => void }) => {
      // Enter can navigate before the focus tooltip finishes opening.
      // Reset its portal even when the destination hash stays the same.
      if (!touch) setTooltipKey((key) => key + 1);
      navigateToSubscriptionSection(event, href);
    },
    "aria-label": `${title} ${label}`,
    "aria-description": secondaryLine,
    ...(touch ? {} : { "data-tooltip-id": id }),
  };
  return (
    <>
      <SubscriptionButtonSlot
        locale={locale}
        measure={{ status, ref: measure, compact }}
      >
        {compact ? (
          <Link
            {...linkProps}
            className={clsx(
              USER_PAGE_HEADER_SURFACE_CLASS,
              USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS,
              PROFILE_MOBILE_OWNER_ACTION_CLASS,
              COMPACT_SIZE,
              "tw-flex tw-w-max tw-items-center tw-text-start tw-text-iron-50 tw-no-underline"
            )}
          >
            {icon}
            {text}
          </Link>
        ) : (
          <ButtonLink
            {...linkProps}
            variant="tertiary"
            size={null}
            className={clsx(
              USER_PAGE_HEADER_SURFACE_CLASS,
              USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS,
              BUTTON_SIZE,
              "tw-w-max !tw-shrink"
            )}
          >
            {icon}
            {text}
          </ButtonLink>
        )}
      </SubscriptionButtonSlot>
      {!touch && (
        <ProfileHeaderTooltipContent
          key={tooltipKey}
          id={id}
          openOnClick={false}
        >
          <span className="tw-block tw-text-balance tw-text-center">
            {secondaryLine}
            {tooltipAction && (
              <span className="tw-text-iron-300">
                {" · "}
                {tooltipAction}
              </span>
            )}
          </span>
        </ProfileHeaderTooltipContent>
      )}
    </>
  );
}

export default function UserPageHeaderSubscriptionStatus({
  profile,
  layout = "card",
}: Readonly<{
  profile: ApiIdentity;
  layout?: SubscriptionStatusLayout;
}>) {
  const locale = useBrowserLocale();
  // Start the coverage request only where the subscription control can be shown.
  const { hideNftPurchasing, reservesNftPurchasingSpace } =
    useNftPurchasingVisibility();
  const profileKey = profile.consolidation_key.trim();
  const profileHref = getProfileSubscriptionsHref(profile);
  const coverageQuery = useSubscriptionCoverage({
    enabled: !hideNftPurchasing,
    profileKey,
  });
  if (!profileKey || !profileHref) {
    return null;
  }

  if (hideNftPurchasing) {
    return reservesNftPurchasingSpace ? (
      <SubscriptionSpace layout={layout} locale={locale} />
    ) : null;
  }

  if (coverageQuery.isLoading) {
    return <SubscriptionLoading layout={layout} locale={locale} />;
  }

  const coverage = coverageQuery.data;
  if (!coverage) {
    return (
      <SubscriptionUnknown href={profileHref} layout={layout} locale={locale} />
    );
  }

  // A newer API may return a status this client cannot display yet.
  const status = COVERAGE_STATES.includes(coverage.status)
    ? getDisplayedSubscriptionCoverageStatus(
        coverage.status,
        coverage.fully_funded_drops
      )
    : ApiSubscriptionCoverageStatus.Unknown;
  const presentation = getSubscriptionCoveragePresentation(locale, status);
  const actionLabel = getSubscriptionCoverageActionLabel(
    locale,
    presentation.action,
    true
  );
  const anchor =
    layout !== "card" && status === ApiSubscriptionCoverageStatus.Covered
      ? "#profile-subscriptions-overview"
      : getSubscriptionCoverageAnchor(presentation.action);
  const href = `${profileHref}${anchor}`;
  const throughKey = isSubscriptionCoverageFundedToForecastEnd(coverage)
    ? "subscriptions.coverage.header.atLeastThrough"
    : "subscriptions.coverage.header.through";
  const secondaryLine = coverage.funded_through
    ? t(locale, throughKey, {
        status: presentation.label,
        token: formatInteger(locale, coverage.funded_through.token_id),
        date: formatSubscriptionCoverageDate(
          locale,
          coverage.funded_through.mint_at
        ),
      })
    : t(locale, "subscriptions.coverage.header.noFundedThrough", {
        status: presentation.label,
      });

  const presentationProps = {
    actionLabel,
    href,
    isUrgentTopUp: isUrgentTopUp(status),
    locale,
    secondaryLine,
    tone: presentation.tone,
  } satisfies SubscriptionCoveragePresentationProps;

  if (layout === "card") {
    return <SubscriptionCard {...presentationProps} />;
  }

  return (
    <SubscriptionButton
      {...presentationProps}
      compact={layout === "compact"}
      status={status}
      label={buttonLabel(locale, status)}
      tooltipAction={presentation.action === "manage" ? actionLabel : null}
    />
  );
}
