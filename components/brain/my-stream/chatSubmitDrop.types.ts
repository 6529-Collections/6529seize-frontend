import { WaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import type { ApiWave } from "@/generated/models/ApiWave";

export interface ChatSubmitDropAction {
  readonly isVisible: boolean;
  readonly canOpen: boolean;
  readonly label: string;
  readonly compactLabel: string;
  readonly restrictionMessage: string | null;
  readonly accessWave?: ApiWave | undefined;
  readonly onViewRules?: (() => void) | undefined;
  readonly onOpen: () => void;
  readonly onOpenWithCurationUrl: (url: string) => void;
}

export interface ChatSubmitDropState {
  readonly submissionExperience: WaveSubmissionExperience;
  readonly initialCurationUrl: string | null;
}

export const getChatSubmitDropLabels = (
  submissionExperience: WaveSubmissionExperience,
  customButtonLabel: string | null = null,
  locale: SupportedLocale = DEFAULT_LOCALE
): {
  readonly label: string;
  readonly compactLabel: string;
} => {
  if (customButtonLabel) {
    return {
      label: customButtonLabel,
      compactLabel: customButtonLabel,
    };
  }

  if (submissionExperience === WaveSubmissionExperience.QUORUM_PROPOSAL) {
    const proposalLabel = t(
      locale,
      "waves.submissionButtonLabel.defaultCreateProposal"
    );

    return {
      label: proposalLabel,
      compactLabel: proposalLabel,
    };
  }

  return {
    label: t(locale, "waves.submissionButtonLabel.defaultSubmitDrop"),
    compactLabel: t(locale, "waves.submissionButtonLabel.defaultDrop"),
  };
};
