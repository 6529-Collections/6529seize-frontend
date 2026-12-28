"use client";

import Link from "next/link";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { PROFILE_PREFERENCES_HREF } from "@/helpers/preferences-navigation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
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
  const locale = useBrowserLocale();
  const label = t(locale, PROFILE_PREFERENCES_BUTTON_KEY);
  if (iconOnly) {
    return (
      <Link
        href={PROFILE_PREFERENCES_HREF}
        aria-label={label}
        title={label}
        className="tw-inline-flex tw-size-11 tw-shrink-0 tw-items-center tw-justify-center tw-text-iron-400 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
      >
        <Cog6ToothIcon className="tw-size-5" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <ButtonLink
      variant="tertiary"
      size="sm"
      href={PROFILE_PREFERENCES_HREF}
      aria-label={label}
      className={`${USER_PAGE_HEADER_SURFACE_CLASS} ${USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS} ${USER_PAGE_HEADER_TOUCH_TARGET_CLASS}`}
    >
      <Cog6ToothIcon className="tw-size-4" aria-hidden="true" />
      <span>{label}</span>
    </ButtonLink>
  );
}
