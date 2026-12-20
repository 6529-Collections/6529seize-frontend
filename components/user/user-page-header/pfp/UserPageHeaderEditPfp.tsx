"use client";

import "@/i18n/namespaces/profile-display";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { AuthContext } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import {
  getProfileImageSizeError,
  isProfileImageTooLarge,
} from "@/components/user/settings/imageValidation";
import UserSettingsImgSelectFile from "@/components/user/settings/UserSettingsImgSelectFile";
import type { ApiMemesLite } from "@/generated/models/ApiMemesLite";
import type { ApiMemesLitePage } from "@/generated/models/ApiMemesLitePage";
import UserSettingsImgSelectMeme from "@/components/user/settings/UserSettingsImgSelectMeme";
import Button from "@/components/utils/button/Button";
import type { ApiCreateOrUpdateProfileRequest } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import {
  commonApiFetch,
  commonApiPost,
  commonApiPostForm,
} from "@/services/api/common-api";
import { uploadProfilePicture } from "@/services/api/profile-picture-upload-api";
import { getUploadErrorMessage } from "@/services/api/upload-error";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { useContext, useState } from "react";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { getUserProfileHeaderMessage } from "../user-page-header.messages";
export default function UserPageHeaderEditPfp({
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

  const { data: memes } = useQuery({
    queryKey: [QueryKey.MEMES_LITE],
    queryFn: async () => {
      const memesResponse = await commonApiFetch<ApiMemesLitePage>({
        endpoint: "memes_lite",
      });
      return memesResponse.data;
    },
  });

  const savedImage = profile.pfp
    ? getScaledImageUri(profile.pfp, ImageScale.W_200_H_200)
    : null;

  const [selectedMeme, setSelectedMeme] = useState<ApiMemesLite | null>(null);
  const [file, setFile] = useState<File | null>();
  const [hasSizeError, setHasSizeError] = useState(false);

  // The preview URL is revoked when the file is replaced or cleared and when
  // the editor unmounts.
  const filePreviewUrl = useObjectUrl(file);
  let imageToShow = savedImage;
  if (file) {
    imageToShow = filePreviewUrl ?? savedImage;
  } else if (selectedMeme) {
    imageToShow = selectedMeme.scaled ?? selectedMeme.image;
  }

  const setSelectedMemeAndRemoveFile = (meme: ApiMemesLite) => {
    setSelectedMeme(meme);
    setFile(null);
    setHasSizeError(false);
  };

  const setFileAndRemoveMeme = (file: File) => {
    setFile(file);
    setSelectedMeme(null);
    setHasSizeError(false);
  };

  const [saving, setSaving] = useState<boolean>(false);

  const updatePfp = useMutation({
    mutationFn: async (body: FormData) => {
      setSaving(true);
      const pfp = body.get("pfp");
      if (!profile.handle) {
        throw new Error("Profile handle is required");
      }
      if (pfp) {
        if (!profile.classification) {
          return;
        }
        const ipfs = await uploadProfilePicture(pfp as File);
        const ipfsBody: ApiCreateOrUpdateProfileRequest = {
          handle: profile.handle,
          classification: profile.classification,
          pfp_url: ipfs,
        };
        if (profile?.banner1) {
          ipfsBody.banner_1 = profile?.banner1;
        }
        if (profile?.banner2) {
          ipfsBody.banner_2 = profile?.banner2;
        }
        const response = await commonApiPost<
          ApiCreateOrUpdateProfileRequest,
          ApiIdentity
        >({
          endpoint: `profiles`,
          body: ipfsBody,
        });
        return response?.pfp;
      } else {
        const response = await commonApiPostForm<{ pfp_url: string }>({
          endpoint: `profiles/${profile.query}/pfp`,
          body: body,
        });
        return response.pfp_url;
      }
    },
    onSuccess: (pfp_url) => {
      onProfileEdit({
        profile: {
          ...profile,
          pfp: pfp_url ?? null,
        },
        previousProfile: null,
      });
      setFile(null);
      setSelectedMeme(null);
      setToast({
        title: t(locale, "user.profileHeader.edit.success"),
        type: "success",
      });
      onClose();
    },
    onError: (error: unknown) => {
      setToast({
        message: getUploadErrorMessage(error),
        type: "error",
      });
    },
    onSettled: () => {
      setSaving(false);
    },
  });

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { success } = await requestAuth();
    if (!success) {
      setToast({
        message: "Log in to save settings.",
        type: "error",
      });
      return;
    }

    if (!file && !selectedMeme) {
      setHasSizeError(false);
      setToast({
        message: "Select an image.",
        type: "error",
      });
      return;
    }

    if (file && isProfileImageTooLarge(file)) {
      setHasSizeError(true);
      return;
    }

    const formData = new FormData();
    if (file) {
      formData.append("pfp", file);
    }
    if (selectedMeme) {
      formData.append("meme", selectedMeme.id.toString());
    }
    await updatePfp.mutateAsync(formData);
  };

  const form = (
    <form onSubmit={onSubmit} className="tw-px-5 sm:tw-px-6">
      <UserSettingsImgSelectMeme
        compact
        memes={memes ?? []}
        onMeme={setSelectedMemeAndRemoveFile}
      />

      <div className="tw-my-4 tw-flex tw-w-full tw-items-center tw-gap-3">
        <span className="tw-h-px tw-flex-1 tw-bg-white/5" />
        <span className="tw-text-xs tw-font-normal tw-text-iron-400">
          {getUserProfileHeaderMessage(
            "user.profileHeader.edit.pictureSourceAlternative"
          )}
        </span>
        <span className="tw-h-px tw-flex-1 tw-bg-white/5" />
      </div>

      <UserSettingsImgSelectFile
        compact
        imageToShow={imageToShow}
        setFile={setFileAndRemoveMeme}
      />
      {hasSizeError && (
        <p
          role="alert"
          lang={locale}
          className="tw-mt-3 tw-rounded-lg tw-border tw-border-solid tw-border-error/20 tw-bg-error/10 tw-px-3 tw-py-2 tw-text-sm tw-text-error"
        >
          {getProfileImageSizeError(locale)}
        </p>
      )}
      <div className="tw-flex tw-flex-col tw-gap-2 tw-pt-5 md:tw-flex-row-reverse md:tw-justify-start">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={saving}
          disabled={!file && !selectedMeme}
          fullWidth
          className="md:tw-w-auto"
        >
          {t(locale, "profileDisplay.controls.savePfp")}
        </Button>
        <Button
          variant="ghost"
          size="lg"
          disabled={saving}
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
      title={getUserProfileHeaderMessage("user.profileHeader.edit.pfp")}
      isOpen={isOpen}
      onClose={onClose}
      onBack={onBack}
      onAfterLeave={onAfterLeave}
      tabletModal
      showHeaderCloseButton
      headerVariant="minimal"
      headerClassName="!tw-px-5 tw-pb-5 sm:!tw-px-6"
      titleClassName="!tw-text-base !tw-font-medium"
      showScrollbar
      maxWidthClass="md:tw-max-w-2xl"
    >
      {form}
    </MobileWrapperDialog>
  );
}
