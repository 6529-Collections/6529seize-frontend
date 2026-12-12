"use client";

import type { ApiRepOverview } from "@/generated/models/ApiRepOverview";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { RateMatter } from "@/types/enums";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import dynamic from "next/dynamic";
import UserPageRateWrapper from "../../utils/rate/UserPageRateWrapper";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

// The grant form loads when the dialog first opens: it brings the chain
// rating writer, which a page that only shows an identity doesn't need.
const UserPageRepNewRep = dynamic(() => import("./UserPageRepNewRep"));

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
        <UserPageRepNewRep
          profile={profile}
          overview={overview}
          onSuccess={onClose}
          onCancel={onClose}
        />
      </UserPageRateWrapper>
    </MobileWrapperDialog>
  );
}
