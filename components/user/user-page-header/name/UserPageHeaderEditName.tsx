"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import { AuthContext } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import UserSettingsUsername from "@/components/user/settings/UserSettingsUsername";
import Button from "@/components/utils/button/Button";
import type { ApiCreateOrUpdateProfileRequest } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { useMutation } from "@tanstack/react-query";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useContext, useState } from "react";
import { getUserProfileHeaderMessage } from "../user-page-header.messages";
export default function UserPageHeaderEditName({
  profile,
  embedded = false,
  isOpen = true,
  onAfterLeave,
  onBack,
  onClose,
}: {
  readonly profile: ApiIdentity;
  readonly embedded?: boolean;
  readonly isOpen?: boolean;
  readonly onAfterLeave?: (() => void) | undefined;
  readonly onBack?: (() => void) | undefined;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const { setToast, requestAuth } = useContext(AuthContext);
  const { onProfileEdit } = useContext(ReactQueryWrapperContext);
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useParams();

  const [userName, setUserName] = useState<string>(profile.handle ?? "");
  const haveChanges = userName !== (profile.handle ?? "");

  const [mutating, setMutating] = useState<boolean>(false);

  const updateUser = useMutation({
    mutationFn: async (body: ApiCreateOrUpdateProfileRequest) => {
      setMutating(true);
      return await commonApiPost<ApiCreateOrUpdateProfileRequest, ApiIdentity>({
        endpoint: `profiles`,
        body,
      });
    },
    onSuccess: async (updatedProfile) => {
      setToast({
        title: t(locale, "user.profileHeader.edit.success"),
        type: "success",
      });
      const newPath = pathname.replace(
        params?.["user"]?.toString() ?? "",
        updatedProfile.handle!?.toLowerCase()
      );
      await router.replace(newPath);
      onProfileEdit({ profile: updatedProfile, previousProfile: profile });
      onClose();
    },
    onError: (error: unknown) => {
      setToast({
        type: "error",
        title: t(locale, "profileDisplay.controls.updateFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
    onSettled: () => {
      setMutating(false);
    },
  });

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!profile.primary_wallet || !profile.classification) {
      return;
    }

    const { success } = await requestAuth();
    if (!success) {
      setToast({
        message: "Log in to save settings.",
        type: "error",
      });
      return;
    }

    const body: ApiCreateOrUpdateProfileRequest = {
      handle: userName,
      classification: profile.classification,
      pfp_url: profile.pfp ?? undefined,
    };

    if (profile.banner1) {
      body.banner_1 = profile.banner1;
    }

    if (profile.banner2) {
      body.banner_2 = profile.banner2;
    }

    if (profile.pfp) {
      body.pfp_url = profile.pfp;
    }

    await updateUser.mutateAsync(body);
  };

  const [available, setAvailable] = useState<boolean>(false);
  const [checkingUsername, setCheckingUsername] = useState<boolean>(false);

  const form = (
    <form
      onSubmit={onSubmit}
      className="tw-flex tw-flex-col tw-gap-y-5 tw-px-5 sm:tw-px-6"
    >
      <UserSettingsUsername
        compact
        userName={userName}
        originalUsername={profile.handle ?? ""}
        setUserName={setUserName}
        setIsAvailable={setAvailable}
        setIsLoading={setCheckingUsername}
      />

      <div className="tw-flex tw-flex-col tw-gap-2 md:tw-flex-row-reverse md:tw-justify-start">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={mutating}
          disabled={!haveChanges || !available || checkingUsername}
          fullWidth
          className="md:tw-w-auto"
        >
          {t(locale, "common.save")}
        </Button>
        <Button
          variant="ghost"
          size="lg"
          disabled={mutating}
          onClick={onClose}
          fullWidth
          className="tw-hidden md:tw-inline-flex md:tw-w-auto"
        >
          {t(locale, "common.cancel")}
        </Button>
      </div>
    </form>
  );

  if (embedded) {
    return form;
  }

  return (
    <MobileWrapperDialog
      title={getUserProfileHeaderMessage("user.profileHeader.edit.name")}
      isOpen={isOpen}
      onClose={onClose}
      onBack={onBack}
      onAfterLeave={onAfterLeave}
      tabletModal
      showHeaderCloseButton
      headerVariant="minimal"
      headerClassName="!tw-px-5 tw-pb-5 sm:!tw-px-6"
      titleClassName="!tw-text-base !tw-font-medium"
      maxWidthClass="md:tw-max-w-xl"
    >
      {form}
    </MobileWrapperDialog>
  );
}
