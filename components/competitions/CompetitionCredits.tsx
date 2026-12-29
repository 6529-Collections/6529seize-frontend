"use client";
import clsx from "clsx";
import type { VoteControlVariant } from "@/components/voting/VoteControl.styles";
import type { ApiCompetitionCreditBudget } from "@/generated/models/ApiCompetitionCreditBudget";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";

export default function CompetitionCredits({
  budget,
  unit,
  variant,
}: {
  readonly budget: ApiCompetitionCreditBudget;
  readonly unit: string;
  readonly variant: VoteControlVariant;
}) {
  const locale = useBrowserLocale();
  const formatCredit = (value: number | null) =>
    value === null ? "—" : formatInteger(locale, value);
  const remaining = formatCredit(budget.remaining);
  const spent = formatCredit(budget.spent);
  const total = formatCredit(budget.available);
  return (
    <div aria-live="polite">
      <dl className="tw-sr-only">
        <dt>{t(locale, "competitions.remaining")}</dt>
        <dd>
          {budget.remaining === null ? remaining : `${remaining} ${unit}`}
        </dd>
        <dt>{t(locale, "competitions.spent")}</dt>
        <dd>{spent}</dd>
        <dt>{t(locale, "competitions.available")}</dt>
        <dd>{total}</dd>
      </dl>
      <div
        data-vote-credits
        aria-hidden="true"
        className={clsx(
          "tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-2 tw-gap-y-0.5 tw-text-xs tw-font-normal tw-proportional-nums tw-leading-4 tw-text-iron-500",
          variant === "default" && "@[22rem]/vote:tw-text-[13px]"
        )}
      >
        <span className="tw-min-w-0 tw-break-words">
          {tRich(locale, "competitions.voteBudget.balance", {
            amount: (
              <bdi
                key="amount"
                className="tw-whitespace-nowrap tw-font-semibold tw-text-iron-300 tw-transition-colors group-focus-within/inline-vote:tw-text-white desktop-hover:group-hover/inline-vote:tw-text-white motion-reduce:tw-transition-none"
              >
                {remaining}
              </bdi>
            ),
            unit,
          })}
        </span>
        <span>
          {t(locale, "competitions.voteBudget.spent", { spent, total })}
        </span>
      </div>
      {budget.remaining === null && (
        <p className="tw-mb-0 tw-mt-3 tw-text-xs tw-text-iron-400">
          {t(locale, "competitions.entryBudget")}
        </p>
      )}
    </div>
  );
}
