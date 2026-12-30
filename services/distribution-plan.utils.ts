import "@/i18n/namespaces/interface-feedback";
import { showAppToast } from "@/components/utils/toast/AppToast";
import { getFriendlyToastContent } from "@/helpers/toast.helpers";
import { DEFAULT_LOCALE, getBrowserLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export const makeErrorToast = (message: string) => {
  const locale =
    typeof window === "undefined" ? DEFAULT_LOCALE : getBrowserLocale();
  const friendly = getFriendlyToastContent({ message, type: "error", locale });

  return showAppToast({
    type: "error",
    ...(friendly ?? {
      title: t(locale, "interface.feedback.requestFailed"),
      description: t(locale, "common.pleaseTryAgain"),
      details: message,
    }),
  });
};
