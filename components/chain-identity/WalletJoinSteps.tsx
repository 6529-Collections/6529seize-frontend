import Link from "next/link";
import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-signing";
import { joinWindow } from "./walletGates";

const EMPHASIS = "tw-font-medium tw-text-iron-100";

export function WalletJoinWarning({
  underRules,
}: {
  readonly underRules: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <p
      id="chain-identity-join-warning"
      className="tw-mb-0 tw-mt-2 tw-max-w-[72ch] tw-text-pretty tw-text-xxs tw-text-iron-400"
    >
      {tRich(
        locale,
        underRules
          ? "chainIdentity.wallets.addWarningUnderRules"
          : "chainIdentity.wallets.addWarning",
        {
          warning: (
            <span key="warning" className={EMPHASIS}>
              {t(
                locale,
                underRules
                  ? "chainIdentity.wallets.addWarningLeadUnderRules"
                  : "chainIdentity.wallets.addWarningLead"
              )}
            </span>
          ),
        }
      )}
    </p>
  );
}

function Step({
  number,
  children,
}: {
  readonly number: number;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  return (
    <li className="tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-3 tw-text-pretty tw-text-xxs tw-text-iron-400">
      <span className="tw-font-medium tw-tabular-nums tw-text-iron-100">
        {formatInteger(locale, number)}
      </span>
      <span>{children}</span>
    </li>
  );
}

export function WalletJoinSteps({
  underRules,
  wait,
}: {
  readonly underRules: boolean;
  readonly wait: {
    readonly count: number;
    readonly days: string;
    readonly date: string;
  } | null;
}) {
  const locale = useBrowserLocale();
  const columns = wait
    ? "@4xl/tools:tw-grid-cols-[0.56fr_1.42fr_1.7fr]"
    : "@4xl/tools:tw-grid-cols-[auto_minmax(0,1fr)]";
  return (
    <ol
      id="chain-identity-join-steps"
      role="list"
      className={`tw-mb-0 tw-mt-5 tw-grid tw-list-none tw-gap-3.5 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-p-0 tw-pt-5 @4xl/tools:tw-gap-8 ${columns}`}
    >
      <Step number={1}>
        {t(
          locale,
          underRules
            ? "chainIdentity.wallets.addFirstSignatureUnderRules"
            : "chainIdentity.wallets.addFirstSignature"
        )}
      </Step>
      <Step number={2}>
        {tRich(
          locale,
          underRules
            ? "chainIdentity.wallets.addSecondSignatureUnderRules"
            : "chainIdentity.wallets.addSecondSignature",
          {
            time: (
              <span key="time" className={`tw-whitespace-nowrap ${EMPHASIS}`}>
                {joinWindow(locale)}
              </span>
            ),
            link: (
              <Link
                key="link"
                href="/network/identity"
                className="tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-[3px] hover:tw-decoration-primary-300"
              >
                {t(locale, "chainIdentity.wallets.addSignLink")}
              </Link>
            ),
          }
        )}
      </Step>
      {wait && (
        <Step number={3}>
          {tRich(locale, "chainIdentity.wallets.joinWaits", {
            count: wait.count,
            days: (
              <span key="days" className={`tw-whitespace-nowrap ${EMPHASIS}`}>
                {wait.days}
              </span>
            ),
            date: (
              <span key="date" className={EMPHASIS}>
                {wait.date}
              </span>
            ),
          })}
        </Step>
      )}
    </ol>
  );
}
