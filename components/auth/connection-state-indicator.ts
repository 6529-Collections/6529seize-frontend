import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/access-actions";

type ConnectionProfileState =
  | "disconnected"
  | "authorized_only"
  | "authorized_connected";

interface ConnectionProfileIndicator {
  state: ConnectionProfileState;
  avatarClassName: string;
  overlayClassName: string;
  buttonClassName: string;
  title: string;
}

export function getConnectionProfileIndicator({
  isAuthenticated,
  isConnected,
  locale = DEFAULT_LOCALE,
}: {
  readonly isAuthenticated: boolean;
  readonly isConnected: boolean;
  readonly locale?: MessageLocale;
}): ConnectionProfileIndicator {
  if (!isAuthenticated) {
    return {
      state: "disconnected",
      avatarClassName: `tw-bg-iron-900 tw-ring-2 tw-ring-inset tw-ring-white/10`,
      overlayClassName: "",
      buttonClassName:
        "tw-border-white/20 tw-bg-iron-900 tw-ring-2 tw-ring-inset tw-ring-white/10",
      title: t(locale, "accessActions.accountDisconnected"),
    };
  }

  if (isConnected) {
    return {
      state: "authorized_connected",
      avatarClassName: `tw-bg-emerald-900/10 tw-ring-2 tw-ring-emerald-600/50`,
      overlayClassName: "tw-bg-emerald-950/10",
      buttonClassName:
        "tw-border-emerald-600/50 tw-bg-emerald-900/10 tw-ring-2 tw-ring-inset tw-ring-emerald-700/50",
      title: t(locale, "accessActions.accountAuthorizedConnected"),
    };
  }

  return {
    state: "authorized_only",
    avatarClassName: `tw-bg-amber-900/10 tw-ring-2 tw-ring-amber-600/50`,
    overlayClassName: "tw-bg-amber-950/10",
    buttonClassName:
      "tw-border-amber-600/50 tw-bg-amber-900/10 tw-ring-2 tw-ring-inset tw-ring-amber-700/50",
    title: t(locale, "accessActions.accountAuthorizedOnly"),
  };
}
