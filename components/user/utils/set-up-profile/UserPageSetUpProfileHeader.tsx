import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-setup";
export default function UserPageSetUpProfileHeader() {
  const locale = useBrowserLocale();

  return (
    <div className="lg:tw-flex lg:tw-items-center lg:tw-justify-between">
      <div className="tw-min-w-0 tw-flex-1">
        <div className="tw-flex tw-flex-col">
          <h2 className="tw-mb-1 tw-text-base tw-font-semibold tw-text-iron-50 sm:tw-text-lg">
            {t(locale, "profileSetup.profileSetupTime")}
          </h2>
        </div>
      </div>
    </div>
  );
}
