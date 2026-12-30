import UserPageErrorWrapper from "@/components/user/utils/UserPageErrorWrapper";
import {
  AboutEditError,
  getAboutErrorType,
  type OmitUnknown,
} from "./about-statement-errors";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

const getErrorText = (
  locale: MessageLocale
): {
  [k in OmitUnknown]: {
    title: string;
    value: string;
  };
} => ({
  [AboutEditError.HATE_SPEECH]: {
    title: t(locale, "user.profileHeader.aboutEdit.errors.hateSpeech.title"),
    value: t(locale, "user.profileHeader.aboutEdit.errors.hateSpeech.value"),
  },
  [AboutEditError.PERSONAL_INSULTS]: {
    title: t(
      locale,
      "user.profileHeader.aboutEdit.errors.personalInsults.title"
    ),
    value: t(
      locale,
      "user.profileHeader.aboutEdit.errors.personalInsults.value"
    ),
  },
  [AboutEditError.INAPPROPRIATE_LANGUAGE]: {
    title: t(
      locale,
      "user.profileHeader.aboutEdit.errors.inappropriateLanguage.title"
    ),
    value: t(
      locale,
      "user.profileHeader.aboutEdit.errors.inappropriateLanguage.value"
    ),
  },
  [AboutEditError.DOXXING]: {
    title: t(locale, "user.profileHeader.aboutEdit.errors.doxxing.title"),
    value: t(locale, "user.profileHeader.aboutEdit.errors.doxxing.value"),
  },
});

export default function UserPageHeaderAboutEditError({
  id = "profile-about-error",
  msg,
  errorType = getAboutErrorType(msg),
  closeError,
}: {
  readonly id?: string;
  readonly msg: string;
  readonly errorType?: AboutEditError;
  readonly closeError: () => void;
}) {
  const locale = useBrowserLocale();
  const errorText =
    errorType === AboutEditError.UNKNOWN
      ? {
          title: t(locale, "user.profileHeader.aboutEdit.errors.unknown.title"),
          value: msg,
        }
      : getErrorText(locale)[errorType];

  return (
    <div id={id} className="tw-mt-3">
      <UserPageErrorWrapper
        closeError={closeError}
        closeLabel={t(locale, "user.profileHeader.aboutEdit.errors.close")}
        fullWidth
      >
        <div className="lg:tw-max-w-xl">
          <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-5 tw-text-error">
            {errorText.title}
          </h3>
          <p className="tw-mb-0 tw-mt-1.5 tw-break-words tw-text-left tw-text-sm tw-font-normal tw-leading-6 tw-text-iron-300">
            {errorText.value}
          </p>
        </div>
      </UserPageErrorWrapper>
    </div>
  );
}
