import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { type MessageKey, t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import { PROFILE_ACTIVITY_BODY } from "@/components/profile-activity/profileActivityTypography";

const actionMessages: Readonly<Partial<Record<string, MessageKey>>> = {
  added: "profileDisplay.activity.action.added",
  removed: "profileDisplay.activity.action.removed",
  created: "profileDisplay.activity.action.created",
  changed: "profileDisplay.activity.action.changed",
  reduced: "profileDisplay.activity.action.reduced",
  to: "profileDisplay.activity.action.to",
  from: "profileDisplay.activity.action.from",
  "created proxy for": "profileDisplay.activity.action.createdProxyFor",
  "created proxy action": "profileDisplay.activity.action.createdProxyAction",
  for: "profileDisplay.activity.action.forProfile",
  proxy: "profileDisplay.activity.action.proxy",
  "status to": "profileDisplay.activity.action.statusTo",
  "end time to": "profileDisplay.activity.action.endTimeTo",
  "credit amount to": "profileDisplay.activity.action.creditAmountTo",
};

export default function ProfileActivityLogItemAction({
  action,
}: {
  readonly action: string;
}) {
  const locale = useBrowserLocale();
  const message = actionMessages[action];
  return (
    <span
      className={`tw-whitespace-nowrap tw-text-sm tw-font-normal tw-text-iron-500 empty:tw-hidden sm:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
    >
      {message ? t(locale, message) : action}
    </span>
  );
}
