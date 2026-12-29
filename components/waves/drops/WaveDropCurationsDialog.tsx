"use client";

import "@/i18n/namespaces/wave-drop-controls";
import { useAuth } from "@/components/auth/Auth";
import MyStreamWaveCurationCreateDialog from "@/components/brain/my-stream/tabs/MyStreamWaveCurationCreateDialog";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { Spinner } from "@/components/dotLoader/DotLoader";
import Button from "@/components/utils/button/Button";
import clsx from "clsx";
import { useId, useMemo, useState } from "react";
import {
  type DropCurationMembership,
  useDropCurations,
} from "@/hooks/drops/useDropCurations";
import { useDropCurationMembershipMutation } from "@/hooks/drops/useDropCurationMembershipMutation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWaveMovedToChain } from "@/hooks/useWavesMovePhase";
import "@/i18n/namespaces/profile-curation";
import { getMessageLocale, t } from "@/i18n/messages";
import { compareLocalized } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import type { ApiWaveMin } from "@/generated/models/ApiWaveMin";

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
};

const isPermissionErrorMessage = (message: string): boolean => {
  const normalizedMessage = message.toLowerCase();

  return (
    normalizedMessage.includes("permission") ||
    normalizedMessage.includes("forbidden") ||
    normalizedMessage.includes("not authorized") ||
    normalizedMessage.includes("not allowed") ||
    normalizedMessage.includes("cannot curate") ||
    normalizedMessage.includes("can't curate") ||
    normalizedMessage.includes("not a member")
  );
};

const getCreateAndAddErrorMessage = (
  locale: SupportedLocale,
  error: unknown
): string => {
  const fallbackErrorMessage = t(
    locale,
    "profileCuration.membership.addFailed"
  );
  const errorMessage = getErrorMessage(error, fallbackErrorMessage);

  if (isPermissionErrorMessage(errorMessage)) {
    return t(locale, "profileCuration.membership.permissionPartial");
  }

  if (errorMessage === fallbackErrorMessage) {
    return t(locale, "profileCuration.membership.fallbackPartial");
  }

  return t(locale, "profileCuration.membership.partialWithDetails", {
    errorMessage,
  });
};

const sortCurationsForDialog = (
  locale: SupportedLocale,
  left: DropCurationMembership,
  right: DropCurationMembership
): number => {
  if (left.drop_included !== right.drop_included) {
    return Number(right.drop_included) - Number(left.drop_included);
  }

  return compareLocalized(locale, left.name, right.name, {});
};

function MembershipActionButton({
  action,
  descriptionId,
  disabled,
  loading,
  onClick,
}: {
  readonly action: "add" | "remove";
  readonly descriptionId: string;
  readonly disabled: boolean;
  readonly loading: boolean;
  readonly onClick: () => void;
}) {
  const locale = useBrowserLocale();
  const isAdd = action === "add";

  return (
    <Button
      type="button"
      disabled={disabled}
      loading={loading}
      aria-describedby={descriptionId}
      onClick={onClick}
      variant={isAdd ? "primary" : "secondary"}
      size="xs"
      className="tw-min-w-[5.5rem] tw-max-w-full !tw-whitespace-normal"
    >
      <span>
        {isAdd ? t(locale, "common.add") : t(locale, "common.remove")}
      </span>
    </Button>
  );
}

function CurationMembershipRow({
  curation,
  disabled,
  loading,
  onUpdateMembership,
}: {
  readonly curation: DropCurationMembership;
  readonly disabled: boolean;
  readonly loading: boolean;
  readonly onUpdateMembership: (
    action: "add" | "remove"
  ) => Promise<void> | void;
}) {
  const descriptionId = useId();
  const membershipAction = curation.drop_included ? "remove" : "add";

  return (
    <div
      className={clsx(
        "tw-group tw-relative tw-flex tw-min-h-16 tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-transition-all tw-duration-300",
        curation.drop_included
          ? "tw-border-white/30 tw-bg-iron-800 tw-p-3.5 tw-shadow-[0_4px_15px_rgba(0,0,0,0.4)]"
          : "tw-border-white/[0.06] tw-bg-iron-950 tw-p-3.5 desktop-hover:hover:tw-border-white/10 desktop-hover:hover:tw-bg-iron-900/60"
      )}
    >
      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-basis-32 tw-flex-nowrap tw-items-center tw-gap-2.5">
        <p
          id={descriptionId}
          className={clsx(
            "tw-m-0 tw-min-w-0 tw-flex-shrink tw-text-md tw-font-semibold tw-leading-tight tw-transition-colors",
            curation.drop_included
              ? "tw-text-iron-50"
              : "tw-text-iron-200 desktop-hover:group-hover:tw-text-iron-50"
          )}
        >
          {curation.name}
        </p>
        <span
          className={clsx(
            "tw-flex tw-h-4 tw-w-4 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-transition-opacity",
            curation.drop_included
              ? "tw-bg-white/15 tw-opacity-100"
              : "tw-opacity-0"
          )}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="tw-h-2.5 tw-w-2.5 tw-text-iron-100"
            stroke="currentColor"
            strokeWidth="4"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
      </div>

      <MembershipActionButton
        action={membershipAction}
        descriptionId={descriptionId}
        disabled={disabled}
        loading={loading}
        onClick={() => onUpdateMembership(membershipAction)}
      />
    </div>
  );
}

export default function WaveDropCurationsDialog({
  dropId,
  wave,
  isOpen,
  onClose,
}: {
  readonly dropId: string;
  readonly wave: Pick<ApiWaveMin, "id" | "admin_group_id">;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  // Curations keep working on 6529.io in a wave that moved; they don't go
  // to the 6529 Network.
  const movedToChain = useWaveMovedToChain(wave);
  const [isCreateCurationOpen, setIsCreateCurationOpen] = useState(false);
  const {
    data: curations = [],
    isLoading,
    isError,
    refetch,
  } = useDropCurations({
    dropId,
    enabled: isOpen,
  });
  const { updateMembershipAsync, isPending, pendingCurationId } =
    useDropCurationMembershipMutation({
      dropId,
      waveId: wave.id,
    });

  const sortedCurations = useMemo(
    () =>
      curations
        .filter((curation) => curation.authenticated_user_can_curate === true)
        .sort((left, right) => sortCurationsForDialog(locale, left, right)),
    [curations, locale]
  );
  const hasVisibleCurations = sortedCurations.length > 0;
  const hasHiddenCurations = curations.length > 0 && !hasVisibleCurations;
  const isFirstCurationEmptyState =
    !isLoading && !isError && !hasHiddenCurations && !hasVisibleCurations;
  const emptyTitleKey = hasHiddenCurations
    ? "waveDropControls.curation.noneManageable"
    : "waveDropControls.curation.noneYet";
  const emptyStateDescription = hasHiddenCurations
    ? t(locale, "profileCuration.membership.emptySome")
    : t(locale, "profileCuration.membership.emptyNone");
  const handleRetry = async () => {
    await refetch();
  };

  const handleClose = () => {
    setIsCreateCurationOpen(false);
    onClose();
  };

  const handleUpdateMembership = async (
    curationId: string,
    action: "add" | "remove"
  ) => {
    try {
      await updateMembershipAsync(curationId, action);
    } catch {
      // The mutation owns the user-facing error toast.
    }
  };

  const handleCreatedFromCurate = async (curation: ApiWaveCuration) => {
    const refreshResult = await refetch();
    const createdCuration = refreshResult.isError
      ? undefined
      : refreshResult.data?.find((item) => item.id === curation.id);

    if (createdCuration?.authenticated_user_can_curate === false) {
      setToast({
        type: "warning",
        message: t(locale, "profileCuration.membership.permissionPartial"),
      });
      return;
    }

    try {
      await updateMembershipAsync(curation.id, "add", {
        suppressToast: true,
      });
      setToast({
        type: "success",
        message: t(locale, "profileCuration.membership.createdAndAdded"),
      });
      handleClose();
    } catch (error) {
      setToast({
        type: "error",
        message: getCreateAndAddErrorMessage(locale, error),
      });
    }
  };

  return (
    <MobileWrapperDialog
      title={t(locale, "profileCuration.actions.manage")}
      isOpen={isOpen}
      onClose={handleClose}
      noPadding
      tabletModal={true}
      tall={true}
      maxWidthClass="md:tw-max-w-lg"
      headerClassName="tw-mb-4 tw-border-b tw-border-solid tw-border-x-0 tw-border-t-0 tw-border-iron-800 tw-pb-3 tw-pt-6"
    >
      <div
        lang={locale}
        className="tw-[overflow-wrap:anywhere] tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-pb-2"
      >
        <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300">
          <div className="tw-flex tw-flex-col tw-gap-6 tw-px-4 tw-pb-6 sm:tw-px-6">
            {!isFirstCurationEmptyState && (
              <div>
                <p className="tw-m-0 tw-text-sm tw-text-iron-400">
                  {t(locale, "profileCuration.membership.description")}
                </p>
              </div>
            )}
            {movedToChain && (
              <p className="tw-m-0 tw-text-sm tw-text-iron-400">
                {t(locale, "wavesMove.curationsStay")}
              </p>
            )}

            {isLoading && (
              <div className="tw-flex tw-flex-1 tw-items-center tw-justify-center tw-py-16">
                <output className="tw-flex tw-items-center tw-gap-3 tw-text-sm tw-font-medium tw-text-iron-400">
                  <Spinner dimension={18} />
                  <span>
                    {t(
                      locale,
                      "waves.dropControls.dropActions.loadingCurationsStatus"
                    )}
                  </span>
                </output>
              </div>
            )}

            {!isLoading && isError && (
              <div className="tw-rounded-2xl tw-border tw-border-solid tw-border-white/[0.06] tw-bg-iron-900 tw-p-6 tw-text-center tw-shadow-sm">
                <p
                  role="alert"
                  className="tw-mb-4 tw-text-sm tw-font-medium tw-text-iron-300"
                >
                  {t(locale, "profileCuration.membership.loadFailed")}
                </p>
                <div className="tw-flex tw-justify-center">
                  <Button
                    onClick={handleRetry}
                    variant="tertiary"
                    size="xs"
                    className="tw-max-w-full !tw-whitespace-normal"
                  >
                    {t(locale, "common.tryAgain")}
                  </Button>
                </div>
              </div>
            )}

            {!isLoading && !isError && sortedCurations.length === 0 && (
              <div className="tw-rounded-2xl tw-border tw-border-solid tw-border-white/[0.06] tw-bg-iron-900 tw-p-8 tw-text-center tw-shadow-sm">
                <h3
                  lang={getMessageLocale(locale, emptyTitleKey)}
                  className="tw-mb-2 tw-mt-0 tw-text-base tw-font-semibold tw-text-iron-100"
                >
                  {t(locale, emptyTitleKey)}
                </h3>
                <p className="tw-mx-auto tw-mb-6 tw-max-w-sm tw-text-sm tw-text-iron-400">
                  {emptyStateDescription}
                </p>
                <div className="tw-flex tw-justify-center">
                  <Button
                    onClick={() => setIsCreateCurationOpen(true)}
                    variant="primary"
                    size="sm"
                    className="tw-max-w-full !tw-whitespace-normal tw-px-4"
                  >
                    {t(
                      locale,
                      "waves.dropControls.dropActions.createFirstCurationLabel"
                    )}
                  </Button>
                </div>
              </div>
            )}

            {!isLoading && !isError && sortedCurations.length > 0 && (
              <div className="tw-flex tw-flex-col tw-gap-4">
                <div className="tw-flex tw-flex-col tw-gap-2">
                  {sortedCurations.map((curation) => (
                    <CurationMembershipRow
                      key={curation.id}
                      curation={curation}
                      disabled={isPending}
                      loading={pendingCurationId === curation.id}
                      onUpdateMembership={async (action) =>
                        await handleUpdateMembership(curation.id, action)
                      }
                    />
                  ))}
                </div>
                <div className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.08] tw-pt-4">
                  <Button
                    onClick={() => setIsCreateCurationOpen(true)}
                    variant="tertiary"
                    className="tw-max-w-full !tw-whitespace-normal"
                    size="xs"
                  >
                    {t(locale, "profileCuration.membership.createNew")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {isCreateCurationOpen && (
        <MyStreamWaveCurationCreateDialog
          wave={wave}
          isOpen={isCreateCurationOpen}
          onClose={() => setIsCreateCurationOpen(false)}
          showSuccessToast={false}
          onSaved={handleCreatedFromCurate}
        />
      )}
    </MobileWrapperDialog>
  );
}
