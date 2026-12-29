"use client";

import PrimaryButton from "@/components/utils/button/PrimaryButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import type { MemesSubmissionIdentity } from "../hooks/useMemesSubmissionIdentity";
import type { SubmissionPhase } from "./SubmissionProgress";
import type { SigningNoteCopy } from "./SubmissionSigningNote";

/**
 * Labels that replace the new-submission ones (an edit: Checking, Waiting for
 * Your Wallet, Saving, Saved), and `closed` when the form can't save.
 */
export interface SubmissionActionLabels {
  readonly checking?: string | undefined;
  readonly signing?: string | undefined;
  readonly processing?: string | undefined;
  readonly success?: string | undefined;
  readonly closed?: string | undefined;
}

/** An edit's own button labels and signing guidance. */
export interface SubmissionEditCopy {
  readonly actionLabels: SubmissionActionLabels;
  readonly signingNote: SigningNoteCopy;
  /** The wait-for-uploads note, in the edit's words. */
  readonly uploadsInProgress: string;
}

function getBusyLabel(
  locale: ReturnType<typeof useBrowserLocale>,
  phase: SubmissionPhase,
  uploadProgress: number,
  labels: SubmissionActionLabels | undefined
): string {
  if (labels?.checking) return labels.checking;
  switch (phase) {
    case "uploading":
      return t(locale, "memes.submission.action.uploading", {
        progress: formatInteger(locale, Math.round(uploadProgress)),
      });
    case "signing":
      return labels?.signing ?? t(locale, "memes.submission.action.signing");
    case "success":
      return labels?.success ?? t(locale, "memes.submission.action.submitted");
    case "processing":
    case "error":
      return (
        labels?.processing ?? t(locale, "memes.submission.action.submitting")
      );
    case "idle":
      return t(locale, "memes.submission.action.submitting");
  }
}

interface SubmissionActionButtonProps {
  readonly identity: MemesSubmissionIdentity;
  readonly isFormValid: boolean;
  readonly isSubmitting: boolean;
  readonly submissionPhase: SubmissionPhase;
  readonly uploadProgress: number;
  readonly submitLabel: string;
  readonly onSubmit: () => void;
  readonly className?: string | undefined;
  readonly labels?: SubmissionActionLabels | undefined;
}

export function SubmissionActionButton({
  identity,
  isFormValid,
  isSubmitting,
  submissionPhase,
  uploadProgress,
  submitLabel,
  onSubmit,
  className,
  labels,
}: SubmissionActionButtonProps) {
  const locale = useBrowserLocale();

  let label = submitLabel;
  let onClicked = onSubmit;
  let loading = false;
  let disabled = false;

  if (isSubmitting) {
    loading = true;
    label = getBusyLabel(locale, submissionPhase, uploadProgress, labels);
  } else if (submissionPhase === "success") {
    label = labels?.success ?? t(locale, "memes.submission.action.submitted");
    disabled = true;
  } else if (labels?.closed) {
    label = labels.closed;
    disabled = true;
  } else {
    switch (identity.status) {
      case "disconnected":
        label = t(locale, "memes.submission.action.connectWallet");
        onClicked = () => void identity.connectWallet();
        break;
      case "connecting":
        label = t(locale, "memes.submission.action.connecting");
        loading = true;
        disabled = true;
        break;
      case "loading-profile":
        label = t(locale, "memes.submission.action.loadingProfile");
        loading = true;
        disabled = true;
        break;
      case "needs-auth":
        label = t(locale, "memes.submission.action.verifyProfile");
        onClicked = () => void identity.verifyProfile();
        break;
      case "verifying-profile":
        label = t(locale, "memes.submission.action.verifyingProfile");
        loading = true;
        disabled = true;
        break;
      case "checking-eligibility":
        label = t(locale, "memes.submission.action.checkingEligibility");
        loading = true;
        disabled = true;
        break;
      case "eligibility-error":
        label = t(locale, "memes.submission.action.retryEligibility");
        onClicked = () => void identity.retryEligibility();
        break;
      case "needs-profile":
      case "ineligible":
      case "limit-reached":
        label = t(locale, "memes.submission.action.switchWallet");
        onClicked = () => void identity.connectWallet();
        break;
      case "not-started":
        label = t(locale, "memes.submission.action.submissionsNotOpen");
        disabled = true;
        break;
      case "ended":
        label = t(locale, "memes.submission.action.submissionsClosed");
        disabled = true;
        break;
      case "paused":
        label = t(locale, "wavesMove.submissionsPaused");
        disabled = true;
        break;
      case "eligible":
        disabled = !isFormValid;
        break;
    }
  }

  const announcedStatus = loading || submissionPhase === "success" ? label : "";

  return (
    <>
      <PrimaryButton
        onClicked={onClicked}
        disabled={disabled}
        loading={loading}
        className={className}
        ariaLabel={label}
      >
        {label}
      </PrimaryButton>
      <span
        className="tw-sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcedStatus}
      </span>
    </>
  );
}
