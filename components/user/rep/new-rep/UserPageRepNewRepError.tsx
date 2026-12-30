"use client";

import UserPageErrorWrapper from "@/components/user/utils/UserPageErrorWrapper";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-rep";
import { t } from "@/i18n/messages";

export type GrantRepErrorField = "category" | "save" | "wallet";

const TITLE_KEYS = {
  category: "rep.categories.validation.errorTitle",
  save: "rep.categories.grant.toast.updateFailed",
  wallet: "rep.categories.grant.errors.walletTitle",
} as const satisfies Record<GrantRepErrorField, string>;

export default function UserPageRepNewRepError({
  field,
  msg,
  showDetails = true,
  closeError,
}: {
  readonly field: GrantRepErrorField;
  readonly msg: string;
  readonly showDetails?: boolean;
  readonly closeError: () => void;
}) {
  const locale = useBrowserLocale();
  return (
    <UserPageErrorWrapper
      closeError={closeError}
      closeLabel={t(locale, "rep.categories.validation.closeErrorLabel")}
    >
      <div className="tw-flex tw-min-w-0 tw-flex-col">
        <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-5 tw-text-error">
          {t(locale, TITLE_KEYS[field])}
        </h3>
        <p className="tw-mb-0 tw-mt-1 tw-break-words tw-text-sm tw-font-medium tw-leading-relaxed tw-text-iron-100">
          {msg}
        </p>
        {field === "category" && showDetails && (
          <p className="tw-mb-0 tw-mt-2 tw-break-words tw-text-left tw-text-xs tw-font-normal tw-leading-relaxed tw-text-iron-300 sm:tw-text-sm">
            {t(locale, "rep.categories.validation.aiFilterDetails")}
          </p>
        )}
      </div>
    </UserPageErrorWrapper>
  );
}
