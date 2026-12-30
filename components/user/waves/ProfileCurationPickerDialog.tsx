import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { RetryButton } from "./UserPageProfileWaveShared";

type CurationPickerVariant = "dropdown" | "mobile-sheet";

type ProfileCurationPickerProps = {
  readonly curations: readonly ApiWaveCuration[];
  readonly selectedCurationId: string | null;
  readonly submittingCurationId: string | null;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly onRetry: () => void;
  readonly onSelectCuration: (curationId: string) => void;
  readonly onCreateCuration: () => void;
  readonly variant: CurationPickerVariant;
};

function ProfileCurationPicker({
  curations,
  selectedCurationId,
  submittingCurationId,
  isLoading,
  isError,
  isFetching,
  onRetry,
  onSelectCuration,
  onCreateCuration,
  variant,
}: ProfileCurationPickerProps) {
  const locale = useBrowserLocale();
  const isMobileSheet = variant === "mobile-sheet";
  const wrapperClassName = isMobileSheet
    ? "tw-px-4 sm:tw-px-6"
    : "tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl";
  const contentInset = isMobileSheet ? "tw-px-0" : "tw-px-1.5";
  const rowPadding = isMobileSheet ? "tw-px-3 tw-py-3" : "tw-px-3 tw-py-2.5";
  const messagePadding = isMobileSheet ? "tw-px-0" : "tw-px-3";
  const footerPadding = isMobileSheet ? "tw-px-0" : "tw-px-3";
  const isAnySubmitting = submittingCurationId !== null;

  const renderRow = ({
    id,
    label,
    isSelected,
    isSubmitting,
    onClick,
  }: {
    readonly id: string;
    readonly label: string;
    readonly isSelected: boolean;
    readonly isSubmitting: boolean;
    readonly onClick: () => void;
  }) => {
    let trailingContent: ReactNode = null;
    if (isSubmitting) {
      trailingContent = <CircleLoader />;
    } else if (isSelected) {
      trailingContent = (
        <CheckCircleIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-emerald-400" />
      );
    }

    return (
      <button
        key={id}
        type="button"
        onClick={onClick}
        disabled={isAnySubmitting || isSelected}
        className={`tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-3 tw-rounded-xl tw-border-0 tw-text-left tw-font-medium tw-text-iron-100 tw-transition tw-duration-200 tw-ease-out focus:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 disabled:tw-cursor-default ${rowPadding} ${
          isSelected
            ? "tw-bg-transparent"
            : "tw-bg-transparent desktop-hover:hover:tw-bg-white/5"
        }`}
      >
        <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-sm">
          {label}
        </span>
        {trailingContent}
      </button>
    );
  };

  let content: ReactNode;
  if (isLoading) {
    content = (
      <div
        className={`tw-flex tw-items-center tw-gap-2 tw-py-3 tw-text-meta tw-font-normal tw-text-iron-500 ${messagePadding}`}
      >
        <CircleLoader />
        <span>{t(locale, "profileCuration.picker.loading")}</span>
      </div>
    );
  } else if (isError) {
    content = (
      <div
        className={`tw-flex tw-flex-col tw-items-start tw-gap-3 tw-py-3 tw-text-meta tw-font-normal tw-text-iron-500 ${messagePadding}`}
      >
        <span>{t(locale, "profileCuration.picker.error")}</span>
        <RetryButton isLoading={isFetching} onClick={onRetry} />
      </div>
    );
  } else if (curations.length === 0) {
    content = (
      <p
        className={`tw-mb-0 tw-py-3 tw-text-meta tw-font-normal tw-text-iron-500 ${messagePadding}`}
      >
        {t(locale, "profileCuration.picker.empty")}
      </p>
    );
  } else {
    content = (
      <>
        {curations.map((curation) =>
          renderRow({
            id: curation.id,
            label: curation.name,
            isSelected: selectedCurationId === curation.id,
            isSubmitting: submittingCurationId === curation.id,
            onClick: () => onSelectCuration(curation.id),
          })
        )}
      </>
    );
  }

  return (
    <section className={wrapperClassName}>
      <div className={`tw-flex tw-flex-col tw-gap-1 ${contentInset}`}>
        {!isMobileSheet && (
          <p className="tw-mb-0 tw-px-3 tw-pb-1 tw-pt-2 tw-text-label tw-font-medium tw-uppercase tw-text-iron-500">
            {t(locale, "profileCuration.picker.heading")}
          </p>
        )}
        {content}
        <div
          className={`tw-mt-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-3 ${footerPadding}`}
        >
          <Button variant="secondary" size="xs" onClick={onCreateCuration}>
            {t(locale, "profileCuration.header.createAnother")}
          </Button>
        </div>
      </div>
    </section>
  );
}

export default function ProfileCurationPickerDialog({
  title,
  isOpen,
  onClose,
  ...pickerProps
}: Omit<ProfileCurationPickerProps, "variant"> & {
  readonly title: string;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  return (
    <MobileWrapperDialog
      title={title}
      titleClassName="!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl"
      isOpen={isOpen}
      onClose={onClose}
      tabletModal
      maxWidthClass="md:tw-max-w-lg"
      headerClassName="tw-pb-4"
    >
      <ProfileCurationPicker {...pickerProps} variant="mobile-sheet" />
    </MobileWrapperDialog>
  );
}
