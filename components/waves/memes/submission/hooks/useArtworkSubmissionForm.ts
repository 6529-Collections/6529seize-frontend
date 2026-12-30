"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { MediaError } from "./artworkExternalMediaState";
import "@/i18n/namespaces/artwork-feedback";
import type { ApiMemeCollaboratorProfile } from "@/generated/models/ApiMemeCollaboratorProfile";

import { useAuth } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { CicStatement } from "@/entities/IProfile";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useReducer, useState } from "react";
import type { MemesSubmissionInitialDraft } from "../utils/submissionDraft";
import { SubmissionStep } from "../types/Steps";
import type { ProposalCardLayout } from "@/lib/proposal-card/document";
import {
  createInitialState,
  formReducer,
  type CreateInitialStateInput,
  type ProfileDefaults,
  type SubmissionAgreement,
} from "./artworkSubmissionFormState";
import {
  getArtworkDraft,
  type RestoredArtworkDraft,
} from "./artworkSubmissionDraft";
import { useArtworkSubmissionFormActions } from "./useArtworkSubmissionFormActions";
import { useArtworkSubmissionMediaControls } from "./useArtworkSubmissionMediaControls";

const getProfileBio = (statements: CicStatement[] | null | undefined): string =>
  statements?.find(
    (statement) =>
      statement.statement_type === STATEMENT_TYPE.BIO &&
      statement.statement_group === STATEMENT_GROUP.GENERAL
  )?.statement_value ?? "";

/** Own the artwork draft and expose field actions while retaining edits across submission steps. */
export function useArtworkSubmissionForm(
  agreement: SubmissionAgreement,
  initialDraft?: MemesSubmissionInitialDraft,
  restoredDraft?: RestoredArtworkDraft,
  /** Terms the artist accepted when submitting, for an edit of that submission. */
  initialAgreement?: SubmissionAgreement
) {
  const locale = useBrowserLocale();
  const mediaError = (error: MediaError) =>
    error === null || typeof error === "string" ? error : t(locale, error.key);
  // Read once, like the rest of the initial state.
  const [submittedAgreement] = useState(initialAgreement);
  const { connectedProfile } = useAuth();
  const isDraftInitialized = Boolean(initialDraft);
  const profileHandle = connectedProfile?.handle ?? "";
  const normalizedProfileHandle = profileHandle.toLowerCase();
  const primaryWallet = connectedProfile?.primary_wallet ?? "";
  const { data: profileStatements } = useQuery<CicStatement[]>({
    queryKey: [QueryKey.PROFILE_CIC_STATEMENTS, normalizedProfileHandle],
    queryFn: async () =>
      await commonApiFetch<CicStatement[]>({
        endpoint: `profiles/${normalizedProfileHandle}/cic/statements`,
      }),
    enabled: !isDraftInitialized && normalizedProfileHandle.length > 0,
    staleTime: 60_000,
  });
  const aboutArtistDefault = useMemo(
    () => getProfileBio(profileStatements),
    [profileStatements]
  );
  const profileIdentityDefaults = useMemo<ProfileDefaults>(
    () => ({
      handle: profileHandle,
      primaryWallet,
    }),
    [primaryWallet, profileHandle]
  );
  const profileDefaults = useMemo<ProfileDefaults>(
    () => ({
      ...profileIdentityDefaults,
      aboutArtist: aboutArtistDefault,
    }),
    [aboutArtistDefault, profileIdentityDefaults]
  );
  const initialStateInput = useMemo<CreateInitialStateInput>(
    () => ({
      initialDraft,
      restoredDraft,
      profileDefaults: profileIdentityDefaults,
      initialAgreement: submittedAgreement,
    }),
    [initialDraft, profileIdentityDefaults, restoredDraft, submittedAgreement]
  );

  const [state, dispatch] = useReducer(
    formReducer,
    initialStateInput,
    createInitialState
  );
  const agreements =
    state.acceptedAgreement?.waveId === agreement.waveId &&
    state.acceptedAgreement.terms === agreement.terms;
  const acceptedAgreement = agreements ? state.acceptedAgreement : null;
  // The wave's terms are still the ones agreed to on submitting. Once they
  // change, the artist accepts the new terms in this form instead.
  const agreedWhenSubmitted =
    agreements &&
    submittedAgreement?.waveId === agreement.waveId &&
    submittedAgreement.terms === agreement.terms;

  const formActions = useArtworkSubmissionFormActions({
    state,
    dispatch,
    agreement,
    agreements,
    profileDefaults,
    shouldApplyProfileDefaults: !isDraftInitialized,
  });
  const mediaControls = useArtworkSubmissionMediaControls({ state, dispatch });
  const setProposalFrame = useCallback((layout: ProposalCardLayout | null) => {
    dispatch({ type: "SET_PROPOSAL_FRAME", payload: layout });
  }, []);
  const traits = useMemo(
    () =>
      profileHandle
        ? { ...state.traits, seizeArtistProfile: profileHandle }
        : state.traits,
    [profileHandle, state.traits]
  );
  const getSubmissionData = useCallback(
    () => ({ ...formActions.getSubmissionData(), traits, acceptedAgreement }),
    [acceptedAgreement, formActions, traits]
  );

  const setCollaborators = useCallback(
    (profiles: ApiMemeCollaboratorProfile[]) =>
      dispatch({ type: "SET_COLLABORATORS", payload: profiles }),
    []
  );
  const draft = useMemo(() => getArtworkDraft(state), [state]);
  return {
    draft,
    collaborators: state.collaborators ?? [],
    setCollaborators,
    proposalFrame: state.proposalFrame,
    setProposalFrame,
    currentStep: agreements ? state.currentStep : SubmissionStep.AGREEMENT,
    agreements,
    agreementReviewRequired: state.acceptedAgreement !== null && !agreements,
    agreedWhenSubmitted,
    setAgreements: formActions.setAgreements,
    handleContinueFromTerms: formActions.handleContinueFromTerms,
    handleContinueFromArtwork: formActions.handleContinueFromArtwork,
    handleBackToArtwork: formActions.handleBackToArtwork,

    artworkUploaded: state.artworkUploaded,
    artworkUrl: state.artworkUrl,
    uploadError: mediaError(state.uploadError),
    selectedFile: state.selectedFile,
    existingMedia: state.existingMedia,
    mediaSource: state.mediaSource,
    externalMediaUrl: state.externalMedia.url,
    externalMediaPreviewUrl: state.externalMedia.previewUrl,
    externalMediaHashInput: state.externalMedia.input,
    externalMediaProvider: state.externalMedia.provider,
    externalMediaMimeType: state.externalMedia.mimeType,
    externalMediaError: mediaError(state.externalMedia.error),
    externalMediaValidationStatus: state.externalMedia.status,
    isExternalMediaValid: state.externalMedia.isValid,
    setArtworkUploaded: mediaControls.setArtworkUploaded,
    setMediaSource: mediaControls.setMediaSource,
    setExternalMediaHash: mediaControls.setExternalMediaHash,
    setExternalMediaProvider: mediaControls.setExternalMediaProvider,
    setExternalMediaMimeType: mediaControls.setExternalMediaMimeType,
    clearExternalMedia: mediaControls.clearExternalMedia,
    handleFileSelect: mediaControls.handleFileSelect,

    traits,
    setTraits: formActions.setTraits,
    updateTraitField: formActions.updateTraitField,
    isAdditionalActionPromised: state.isAdditionalActionPromised,
    setAdditionalActionPromised: formActions.setAdditionalActionPromised,
    setAdditionalActionPlan: formActions.setAdditionalActionPlan,

    operationalData: state.operationalData,
    setAirdropConfig: formActions.setAirdropConfig,
    setPaymentInfo: formActions.setPaymentInfo,
    setAllowlistBatches: formActions.setAllowlistBatches,
    setAdditionalMedia: formActions.setAdditionalMedia,
    setCommentary: formActions.setCommentary,
    setAboutArtist: formActions.setAboutArtist,

    getSubmissionData,
    getMediaSelection: formActions.getMediaSelection,
  };
}

export type ArtworkSubmissionForm = ReturnType<typeof useArtworkSubmissionForm>;
