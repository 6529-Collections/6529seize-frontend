import type { ExternalMediaState } from "./artworkExternalMediaState";
import type { FormState } from "./artworkSubmissionFormState";

export type ArtworkDraft = Pick<
  FormState,
  | "hasStartedArtwork"
  | "collaborators"
  | "proposalFrame"
  | "currentStep"
  | "acceptedAgreement"
  | "traits"
  | "mediaSource"
  | "selectedFile"
  | "operationalData"
  | "isAdditionalActionPromised"
> & {
  readonly externalMedia: Pick<
    ExternalMediaState,
    "input" | "provider" | "mimeType"
  >;
};

export interface RestoredArtworkDraft {
  readonly draft: ArtworkDraft;
  readonly savedOnDevice: boolean;
  readonly filePreview: string | null;
}

/** Retain user inputs and the original file. Rebuild previews and validation on reopen. */
export function getArtworkDraft(state: FormState): ArtworkDraft | null {
  if (!state.acceptedAgreement && !state.hasStartedArtwork) return null;
  const { input, provider, mimeType } = state.externalMedia;
  return {
    hasStartedArtwork: state.hasStartedArtwork,
    collaborators: state.collaborators ?? [],
    proposalFrame: state.proposalFrame,
    currentStep: state.currentStep,
    acceptedAgreement: state.acceptedAgreement,
    traits: state.traits,
    mediaSource: state.mediaSource,
    selectedFile: state.selectedFile,
    operationalData: state.operationalData,
    isAdditionalActionPromised: state.isAdditionalActionPromised,
    externalMedia: { input, provider, mimeType },
  };
}
