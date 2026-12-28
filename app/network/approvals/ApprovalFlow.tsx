import {
  ArrowRightIcon,
  CheckBadgeIcon,
  DocumentCheckIcon,
  EyeIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import type { ComponentType, SVGProps } from "react";

import { TDH_TEXT } from "@/app/network/tdh/TDHSection";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/approvals";

interface FlowStep {
  readonly key: "owners" | "record" | "read" | "act";
  readonly icon: ComponentType<SVGProps<SVGSVGElement>>;
  /**
   * Whether the step works today. A step that is not live carries the
   * `approvals.flow.notLiveLabel` label, and `approvals.flow.notLive` names it.
   */
  readonly live: boolean;
}

const FLOW_STEPS: readonly FlowStep[] = [
  { key: "owners", icon: UserGroupIcon, live: true },
  { key: "record", icon: DocumentCheckIcon, live: true },
  { key: "read", icon: EyeIcon, live: false },
  { key: "act", icon: CheckBadgeIcon, live: false },
];

const STEP_CARD =
  "tw-relative tw-flex tw-items-start tw-gap-4 tw-rounded-xl tw-border tw-bg-iron-900/50 tw-p-5 @[56rem]/flow:tw-flex-col @[56rem]/flow:tw-gap-3";
const LIVE_STEP_BORDER = "tw-border-solid tw-border-iron-800";
// A step that is not live yet has a dashed outline and a label in words under
// its title. The line under the flow says the same, so neither the outline nor
// a colour is ever the only sign.
const PENDING_STEP_BORDER = "tw-border-dashed tw-border-iron-600";
const PENDING_STEP_LABEL =
  "tw-mb-0 tw-mt-1.5 tw-w-fit tw-rounded-full tw-border tw-border-dashed tw-border-iron-500 tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-leading-5 tw-text-iron-200";
// The arrow sits in the gap after a step: below it in the stacked layout, to
// its right in the row layout.
const STEP_ARROW =
  "tw-absolute -tw-bottom-7 tw-left-1/2 tw-size-5 -tw-translate-x-1/2 tw-rotate-90 tw-text-primary-300 @[56rem]/flow:-tw-right-7 @[56rem]/flow:tw-bottom-auto @[56rem]/flow:tw-left-auto @[56rem]/flow:tw-top-1/2 @[56rem]/flow:tw-translate-x-0 @[56rem]/flow:-tw-translate-y-1/2 @[56rem]/flow:tw-rotate-0";

/**
 * The four steps of an approval, as an ordered list: stacked on a narrow
 * column and in one row on a wide one. The list is the text alternative, so
 * the icons and arrows are decorative.
 */
export default function ApprovalFlow({
  locale,
}: {
  readonly locale: SupportedLocale;
}) {
  return (
    <div className="tw-@container/flow">
      <ol
        // Keeps the list role where a browser drops it for `list-style: none`.
        role="list"
        aria-label={t(locale, "approvals.flow.label")}
        className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-9 tw-p-0 @[56rem]/flow:tw-grid-cols-4"
      >
        {FLOW_STEPS.map(({ key, icon: StepIcon, live }, index) => (
          <li
            key={key}
            className={`${STEP_CARD} ${live ? LIVE_STEP_BORDER : PENDING_STEP_BORDER}`}
          >
            <div className="tw-flex tw-flex-none tw-flex-col tw-items-center tw-gap-2 @[56rem]/flow:tw-flex-row @[56rem]/flow:tw-gap-3">
              <span className="tw-flex tw-size-8 tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-100 tw-text-sm tw-font-semibold tw-text-iron-950">
                {formatInteger(locale, index + 1)}
              </span>
              <StepIcon
                aria-hidden="true"
                className="tw-size-7 tw-text-primary-300"
              />
            </div>
            <div className="tw-min-w-0">
              <p className="tw-m-0 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50">
                {t(locale, `approvals.flow.${key}.title`)}
              </p>
              {!live && (
                <p className={PENDING_STEP_LABEL}>
                  {t(locale, "approvals.flow.notLiveLabel")}
                </p>
              )}
              <p className={`${TDH_TEXT} tw-mt-1`}>
                {t(locale, `approvals.flow.${key}.body`)}
              </p>
            </div>
            {index < FLOW_STEPS.length - 1 && (
              <ArrowRightIcon aria-hidden="true" className={STEP_ARROW} />
            )}
          </li>
        ))}
      </ol>
      <p className="tw-mb-0 tw-mt-5 tw-text-sm tw-leading-6 tw-text-iron-400">
        {t(locale, "approvals.flow.notLive")}
      </p>
    </div>
  );
}
