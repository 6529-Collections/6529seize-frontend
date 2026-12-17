"use client";

import ButtonLink from "@/components/utils/button/ButtonLink";
import { PROFILE_PREFERENCES_HREF } from "@/helpers/preferences-navigation";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { Cog6ToothIcon } from "@heroicons/react/24/outline";
import {
  USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS,
  USER_PAGE_HEADER_SURFACE_CLASS,
  USER_PAGE_HEADER_TOUCH_TARGET_CLASS,
} from "./user-page-header-surface";

const PROFILE_PREFERENCES_BUTTON_KEY = "profilePreferences.button";

export default function ProfilePreferencesButton({
  iconOnly = false,
}: {
  readonly iconOnly?: boolean;
}) {
  if (iconOnly) {
    return (
      <ButtonLink
        variant="tertiary"
        size={null}
        href={PROFILE_PREFERENCES_HREF}
        aria-label={t(DEFAULT_LOCALE, PROFILE_PREFERENCES_BUTTON_KEY)}
        title={t(DEFAULT_LOCALE, PROFILE_PREFERENCES_BUTTON_KEY)}
        className="tw-group tw-size-11 !tw-rounded-full !tw-border-transparent !tw-bg-transparent !tw-p-1 !tw-shadow-none focus-visible:!tw-outline-none active:!tw-bg-transparent desktop-hover:hover:!tw-border-transparent desktop-hover:hover:!tw-bg-transparent"
      >
        <span className="tw-box-border tw-inline-flex tw-size-9 tw-flex-none tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-white/15 tw-bg-black/75 tw-text-iron-100 tw-shadow-[0_8px_24px_rgba(0,0,0,0.32)] tw-transition-colors group-focus-visible:tw-ring-2 group-focus-visible:tw-ring-primary-400 group-focus-visible:tw-ring-offset-2 group-focus-visible:tw-ring-offset-black desktop-hover:group-hover:tw-bg-black/90 motion-reduce:tw-transition-none">
          <Cog6ToothIcon className="tw-size-[1.125rem]" aria-hidden="true" />
        </span>
      </ButtonLink>
    );
  }

  return (
    <ButtonLink
      variant="tertiary"
      size="sm"
      href={PROFILE_PREFERENCES_HREF}
      aria-label={t(DEFAULT_LOCALE, PROFILE_PREFERENCES_BUTTON_KEY)}
      className={`${USER_PAGE_HEADER_SURFACE_CLASS} ${USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS} ${USER_PAGE_HEADER_TOUCH_TARGET_CLASS}`}
    >
      <Cog6ToothIcon className="tw-size-4" aria-hidden="true" />
      <span>{t(DEFAULT_LOCALE, PROFILE_PREFERENCES_BUTTON_KEY)}</span>
    </ButtonLink>
  );
}
