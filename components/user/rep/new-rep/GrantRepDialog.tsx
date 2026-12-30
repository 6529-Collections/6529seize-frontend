"use client";

import type { ApiRepOverview } from "@/generated/models/ApiRepOverview";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { RateMatter } from "@/types/enums";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { createLazyComponentLoader } from "@/components/utils/lazy-load/createLazyComponentLoader";
import LazyBodyLoading from "@/components/utils/lazy-load/LazyBodyLoading";
import type { ComponentProps } from "react";
import UserPageRateWrapper from "../../utils/rate/UserPageRateWrapper";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-rep";
import { t } from "@/i18n/messages";
import type UserPageRepNewRepComponent from "./UserPageRepNewRep";

// The grant form is in its own chunk: it brings the chain rating writer,
// which a page that only shows an identity doesn't need.
const grantFormLoader = createLazyComponentLoader<
  ComponentProps<typeof UserPageRepNewRepComponent>
>(() => import("./UserPageRepNewRep"));
const UserPageRepNewRep = grantFormLoader.Loaded;

/**
 * Fetches the grant form ahead of the dialog's first open: on the visitor's
 * first interaction with the page, or once the browser is idle. Opening
 * never depends on it: the form loads on demand too.
 */
export const useGrantFormEarlyPreload = grantFormLoader.usePreloadEarly;

export default function GrantRepDialog({
  profile,
  overview,
  isOpen,
  onClose,
}: {
  readonly profile: ApiIdentity;
  readonly overview: ApiRepOverview | null;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  // Fetches on the first open if no preload has; once cached, the form
  // renders in the same commit as the open.
  const isReady = grantFormLoader.useIsReady({ enabled: isOpen });
  return (
    <MobileWrapperDialog
      title={t(locale, "rep.categories.grant.actions.grant")}
      isOpen={isOpen}
      onClose={onClose}
      tabletModal
      desktopAlign="top"
      maxWidthClass="md:tw-max-w-md"
      headerClassName="tw-mb-5"
      headerVariant="minimal"
      scrollableContent={false}
      surfaceClassName="tw-bg-iron-950 md:[--mobile-wrapper-dialog-resting-height:80dvh]"
    >
      <UserPageRateWrapper profile={profile} type={RateMatter.REP}>
        {isReady ? (
          <UserPageRepNewRep
            profile={profile}
            overview={overview}
            onSuccess={onClose}
            onCancel={onClose}
          />
        ) : (
          <LazyBodyLoading />
        )}
      </UserPageRateWrapper>
    </MobileWrapperDialog>
  );
}
