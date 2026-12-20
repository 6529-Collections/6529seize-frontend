"use client";

import "@/i18n/namespaces/distribution-plan-actions";
import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import { AuthContext } from "@/components/auth/Auth";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { MEMES_CONTRACT } from "@/constants/constants";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import { ApiDistributionAirdropsCsvUploadRequest } from "@/generated/models/ApiDistributionAirdropsCsvUploadRequest";
import { ApiDistributionAirdropsUploadResponse } from "@/generated/models/ApiDistributionAirdropsUploadResponse";
import type { DistributionOverview } from "@/generated/models/DistributionOverview";
import { DistributionPhoto } from "@/generated/models/DistributionPhoto";
import { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { apiUrl } from "@/services/api/api-endpoints";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { getAuthJwt, getStagingAuth } from "@/services/auth/auth.utils";
import {
  DistributionPhotosChangedError,
  getDistributionPhotos,
  saveDistributionPhotos,
} from "@/services/distribution/distributionPhotoUpload";
import {
  type ReactElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import useDownloader from "@/hooks/useDownloader";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { DistributionAirdropsPhase } from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdrops";
import { ConfirmTokenIdModal } from "./ReviewDistributionPlanTableSubscriptionFooterConfirmTokenId";
import type { ReviewDialogSelection } from "./ReviewDistributionPlanTableSubscriptionFooterModal";
import type { GithubUploadResult } from "./ReviewDistributionPlanTableSubscriptionFooterGithubUploadModal";
import { SubscriptionFooterMain } from "./ReviewDistributionPlanTableSubscriptionFooterMain";
import { resolveForgePhaseInputs } from "@/services/api/drop-forge-process-inputs";
import { useEmmaPreparationMode } from "@/hooks/useEmmaPreparationMode";
import { ApiDropForgePreparationModeEnum as PreparationMode } from "@/generated/models/ApiDropForgePreparation";
import ProcessAndFinalize from "../ProcessAndFinalize";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import "@/i18n/namespaces/emma";
import { isSubscriptionsAdmin } from "./ReviewDistributionPlanTableSubscription.utils";

function getErrorMessage(error: unknown, locale: SupportedLocale): string {
  if (typeof error === "string") {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return t(locale, "distributionPlanActions.requestError");
}

function getPreparationStatus(
  mode: PreparationMode | undefined,
  showManual: boolean,
  locale: SupportedLocale
): string | undefined {
  if (mode === PreparationMode.Manual) {
    return t(locale, "emma.review.manualLocked");
  }
  if (mode === PreparationMode.Unstarted && showManual) {
    return t(locale, "emma.review.manualOpen");
  }
  return undefined;
}

function useReviewDialogSelection<T>() {
  const [dialog, setDialog] = useState<ReviewDialogSelection<T> | null>(null);
  const open = useCallback(
    (value: T) => setDialog({ value, isOpen: true }),
    []
  );
  const close = useCallback(
    () => setDialog((current) => current && { ...current, isOpen: false }),
    []
  );
  const finishClose = useCallback(
    () => setDialog((current) => (current?.isOpen ? current : null)),
    []
  );
  return { dialog, open, close, finishClose };
}

type TokenEditState = "open" | "closing" | null;

function renderTokenDialog({
  plan,
  confirmedTokenId,
  editState,
  onConfirm,
  onClose,
  onAfterLeave,
}: Readonly<{
  plan: AllowlistDescription | null;
  confirmedTokenId: string | null;
  editState: TokenEditState;
  onConfirm: (tokenId: string) => void;
  onClose: () => void;
  onAfterLeave: () => void;
}>) {
  if (!plan) return null;

  return (
    <ConfirmTokenIdModal
      key={plan.id}
      plan={plan}
      initialTokenId={confirmedTokenId ?? undefined}
      show={!confirmedTokenId || editState === "open"}
      onConfirm={onConfirm}
      onClose={editState === null ? undefined : onClose}
      onAfterLeave={onAfterLeave}
    />
  );
}

export function ReviewDistributionPlanTableSubscriptionFooter({
  showManual = false,
  onChooseManual,
  onClearManualChoice,
}: Readonly<{
  showManual?: boolean;
  onChooseManual?: () => void;
  onClearManualChoice?: () => void;
}> = {}) {
  const locale = useBrowserLocale();
  const {
    distributionPlan,
    phases,
    confirmedTokenId,
    isTokenIdReady,
    setConfirmedTokenId,
  } = useContext(DistributionPlanToolContext);
  const { connectedProfile, setToast } = useContext(AuthContext);
  const { seizeSettings } = useSeizeSettings();
  const distributionAdminWallets = useMemo(
    () =>
      Array.isArray(seizeSettings.distribution_admin_wallets)
        ? seizeSettings.distribution_admin_wallets
        : [],
    [seizeSettings.distribution_admin_wallets]
  );

  const canPrepare = isSubscriptionsAdmin(
    connectedProfile,
    distributionAdminWallets
  );
  const preparation = useEmmaPreparationMode(
    MEMES_CONTRACT,
    confirmedTokenId,
    distributionPlan?.id,
    canPrepare
  );

  const {
    dialog: photosDialog,
    open: openPhotosDialog,
    close: closePhotosDialog,
    finishClose: finishPhotosDialog,
  } = useReviewDialogSelection<{ mode: "upload" | "view"; tokenId: string }>();
  const {
    dialog: airdropUploadDialog,
    open: openAirdropUpload,
    close: closeAirdropUpload,
    finishClose: finishAirdropUpload,
  } = useReviewDialogSelection<DistributionAirdropsPhase>();
  const {
    dialog: airdropViewerDialog,
    open: openAirdropViewer,
    close: closeAirdropViewer,
    finishClose: finishAirdropViewer,
  } = useReviewDialogSelection<DistributionAirdropsPhase>();
  const [tokenEditState, setTokenEditState] = useState<TokenEditState>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingAirdropsPhase, setUploadingAirdropsPhase] =
    useState<DistributionAirdropsPhase | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [isUploadingToGithub, setIsUploadingToGithub] = useState(false);
  const [showGithubModal, setShowGithubModal] = useState(false);
  const [githubUploadResult, setGithubUploadResult] =
    useState<GithubUploadResult | null>(null);
  const [githubUploadError, setGithubUploadError] = useState<string | null>(
    null
  );
  const [viewingPhotos, setViewingPhotos] = useState(false);
  const [viewedPhotos, setViewedPhotos] = useState<DistributionPhoto[]>([]);
  const [viewedPhotosError, setViewedPhotosError] = useState<string | null>(
    null
  );
  const [downloadingAirdropsPhases, setDownloadingAirdropsPhases] = useState<
    Record<DistributionAirdropsPhase, boolean>
  >({
    artist: false,
    team: false,
  });
  const [viewingAirdropsPhase, setViewingAirdropsPhase] =
    useState<DistributionAirdropsPhase | null>(null);
  const [viewedAirdrops, setViewedAirdrops] = useState<PhaseAirdrop[]>([]);
  const [viewedAirdropsError, setViewedAirdropsError] = useState<string | null>(
    null
  );

  const buildAirdropsDownloadHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      Accept: "text/csv",
    };
    const apiAuth = getStagingAuth();
    const walletAuth = getAuthJwt();

    if (apiAuth) {
      headers["x-6529-auth"] = apiAuth;
    }
    if (walletAuth) {
      headers["Authorization"] = `Bearer ${walletAuth}`;
    }

    return headers;
  }, []);

  const {
    download: downloadAirdropsCsv,
    share: shareAirdropsCsv,
    canSaveToDevice: canSaveAirdropsToDevice,
    error: airdropsDownloadError,
  } = useDownloader();
  const photosViewerRequestIdRef = useRef(0);
  const airdropsViewerRequestIdRef = useRef(0);

  const queryClient = useQueryClient();
  const planId = distributionPlan?.id;
  const profileKey = (
    connectedProfile?.id ?? connectedProfile?.primary_wallet
  )?.toLowerCase();
  const {
    data,
    isError,
    isFetching: isLoadingOverview,
    refetch: refetchOverview,
  } = useQuery({
    queryKey: [
      "emma-distribution-overview",
      planId,
      profileKey,
      MEMES_CONTRACT,
      confirmedTokenId,
    ],
    queryFn:
      canPrepare && planId !== undefined && confirmedTokenId !== null
        ? ({ signal }) =>
            commonApiFetch<DistributionOverview>({
              endpoint: `distributions/${MEMES_CONTRACT}/${confirmedTokenId}/overview`,
              signal,
            })
        : skipToken,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const overview = isError ? null : (data ?? null);
  const refreshOverview = useCallback(
    (contract: string, tokenId: string) =>
      queryClient.invalidateQueries({
        queryKey: [
          "emma-distribution-overview",
          planId,
          profileKey,
          contract,
          tokenId,
        ],
        exact: true,
      }),
    [planId, profileKey, queryClient]
  );

  useEffect(() => {
    if (!airdropsDownloadError?.errorMessage) {
      return;
    }

    setToast({
      type: "error",
      title: t(locale, "distributionPlanActions.downloadAirdropsError"),
      description: t(locale, "common.pleaseTryAgain"),
      details: airdropsDownloadError.errorMessage,
    });
  }, [locale, airdropsDownloadError, setToast]);

  const closeTokenEditor = () => {
    setTokenEditState((current) => (current === "open" ? "closing" : current));
  };

  const handleConfirmTokenId = (tokenId: string) => {
    if (tokenId.trim() !== confirmedTokenId) {
      onClearManualChoice?.();
      setConfirmedTokenId(tokenId);
    }
    closeTokenEditor();
  };

  const resetSubscriptions = async (
    contract: string,
    tokenId: string,
    planId: string
  ) => {
    setIsResetting(true);
    try {
      await commonApiPost({
        endpoint: `subscriptions/allowlists/${contract}/${tokenId}/${planId}/reset`,
        body: {},
      });
      onClearManualChoice?.();
      setResetCount((count) => count + 1);
      setToast({
        type: "success",
        message: t(locale, "emma.subscriptionsResetStatus"),
      });
      await Promise.all([
        preparation.refresh(),
        refreshOverview(contract, tokenId),
      ]);
    } catch (error: unknown) {
      setToast({
        type: "error",
        title: t(locale, "emma.resetSubscriptionsError"),
        description: t(locale, "emma.pleaseTryAgainReset"),
        details: getToastErrorDetails(error),
      });
    } finally {
      setIsResetting(false);
    }
  };

  const finalizeDistribution = async (contract: string, tokenId: string) => {
    setIsFinalizing(true);
    try {
      const response = await commonApiPost<
        Record<string, never>,
        {
          success: boolean;
          message?: string;
          error?: string;
        }
      >({
        endpoint: `distributions/${contract}/${tokenId}/normalize`,
        body: {},
      });

      if (response.success) {
        setToast({
          type: "success",
          title: t(locale, "emma.distributionNormalizedStatus"),
          description: response.message,
        });
        await Promise.all([
          preparation.refresh(),
          refreshOverview(contract, tokenId),
        ]);
      } else {
        setToast({
          type: "error",
          title: t(locale, "emma.normalizeDistributionError"),
          description: t(locale, "emma.pleaseTryAgainReset"),
          details: response.error,
        });
      }
    } catch (error: unknown) {
      void preparation.refresh();
      setToast({
        type: "error",
        title: t(locale, "emma.normalizeDistributionError"),
        description: t(locale, "emma.pleaseTryAgainReset"),
        details: getToastErrorDetails(error),
      });
    } finally {
      setIsFinalizing(false);
    }
  };

  const uploadToGithub = async (contract: string, tokenId: string) => {
    setShowGithubModal(true);
    setGithubUploadResult(null);
    setGithubUploadError(null);
    setIsUploadingToGithub(true);
    try {
      const response = await commonApiPost<
        Record<string, never>,
        GithubUploadResult
      >({
        endpoint: `distributions/${contract}/${tokenId}/github-upload`,
        body: {},
      });
      setGithubUploadResult(response);
      if (response.success) void refreshOverview(contract, tokenId);
    } catch (error: unknown) {
      setGithubUploadError(getErrorMessage(error, locale));
    } finally {
      setIsUploadingToGithub(false);
    }
  };

  const handleSavePhotos = useCallback(
    async (
      contract: string,
      tokenId: string,
      photos: readonly (string | File)[]
    ) => {
      setIsUploading(true);
      try {
        await saveDistributionPhotos({
          contract,
          tokenId,
          photos,
          expectedLinks: viewedPhotos.map(({ link }) => link),
        });
        setToast({
          type: "success",
          title: t(locale, "emma.review.photosSaved"),
        });
        await refreshOverview(contract, tokenId);
        return null;
      } catch (error: unknown) {
        return error instanceof DistributionPhotosChangedError
          ? t(locale, "emma.review.photosChangedWhileEditing")
          : (getToastErrorDetails(error) ??
              t(locale, "emma.review.photosSaveError"));
      } finally {
        setIsUploading(false);
      }
    },
    [locale, refreshOverview, setToast, viewedPhotos]
  );

  const handleShowPhotos = useCallback(
    async (contract: string, tokenId: string, mode: "upload" | "view") => {
      const requestId = photosViewerRequestIdRef.current + 1;
      photosViewerRequestIdRef.current = requestId;
      openPhotosDialog({ mode, tokenId });
      setViewingPhotos(true);
      setViewedPhotos([]);
      setViewedPhotosError(null);

      try {
        const photos = await getDistributionPhotos(contract, tokenId);
        if (photosViewerRequestIdRef.current !== requestId) {
          return;
        }
        setViewedPhotos(photos);
      } catch (error: unknown) {
        if (photosViewerRequestIdRef.current !== requestId) {
          return;
        }
        setViewedPhotosError(getErrorMessage(error, locale));
      } finally {
        if (photosViewerRequestIdRef.current === requestId) {
          setViewingPhotos(false);
        }
      }
    },
    [locale, openPhotosDialog]
  );

  const handleCloseViewPhotos = () => {
    photosViewerRequestIdRef.current += 1;
    closePhotosDialog();
  };

  const handlePhotosAfterLeave = () => {
    if (photosDialog?.isOpen !== false) return;
    finishPhotosDialog();
    setViewingPhotos(false);
    setViewedPhotos([]);
    setViewedPhotosError(null);
  };

  const handleUploadAirdrops = useCallback(
    async (
      contract: string,
      tokenId: string,
      phase: DistributionAirdropsPhase,
      csvContent: string
    ): Promise<boolean> => {
      const uploadError =
        phase === "artist"
          ? t(locale, "distributionPlanActions.artistUploadError")
          : t(locale, "distributionPlanActions.teamUploadError");
      setUploadingAirdropsPhase(phase);
      try {
        const response = await commonApiPost<
          ApiDistributionAirdropsCsvUploadRequest,
          ApiDistributionAirdropsUploadResponse & {
            error?: string | undefined;
          }
        >({
          endpoint: `distributions/${contract}/${tokenId}/${phase}-airdrops`,
          body: { csv: csvContent },
        });

        if (response.success) {
          setToast({
            type: "success",
            title:
              phase === "artist"
                ? t(locale, "distributionPlanActions.artistUploaded")
                : t(locale, "distributionPlanActions.teamUploaded"),
            description: response.message,
          });
          await refreshOverview(contract, tokenId);
          return true;
        }

        setToast({
          type: "error",
          title: uploadError,
          description: t(locale, "distributionPlanActions.checkCsv"),
          details: response.error,
        });
      } catch (error: unknown) {
        setToast({
          type: "error",
          title: uploadError,
          description: t(locale, "distributionPlanActions.checkCsv"),
          details: getToastErrorDetails(error),
        });
      } finally {
        setUploadingAirdropsPhase(null);
      }

      return false;
    },
    [locale, refreshOverview, setToast]
  );

  // Runs a download or, in apps that save to the device, a share.
  const handleDownloadAirdrops = useCallback(
    async (
      deliver: typeof downloadAirdropsCsv,
      contract: string,
      tokenId: string,
      phase: DistributionAirdropsPhase
    ) => {
      setDownloadingAirdropsPhases((current) => ({
        ...current,
        [phase]: true,
      }));
      try {
        await deliver(
          apiUrl(`/api/distributions/${contract}/${tokenId}/${phase}-airdrops`),
          `${phase}_airdrops_${tokenId}.csv`,
          undefined,
          {
            headers: buildAirdropsDownloadHeaders(),
          }
        );
      } finally {
        setDownloadingAirdropsPhases((current) => ({
          ...current,
          [phase]: false,
        }));
      }
    },
    [buildAirdropsDownloadHeaders]
  );

  const handleShowViewAirdrops = useCallback(
    async (
      contract: string,
      tokenId: string,
      phase: DistributionAirdropsPhase
    ) => {
      const requestId = airdropsViewerRequestIdRef.current + 1;
      airdropsViewerRequestIdRef.current = requestId;
      openAirdropViewer(phase);
      setViewingAirdropsPhase(phase);
      setViewedAirdrops([]);
      setViewedAirdropsError(null);

      try {
        const data = await commonApiFetch<PhaseAirdrop[]>({
          endpoint: `distributions/${contract}/${tokenId}/${phase}-airdrops`,
        });
        if (airdropsViewerRequestIdRef.current !== requestId) {
          return;
        }
        setViewedAirdrops(data);
      } catch (error: unknown) {
        if (airdropsViewerRequestIdRef.current !== requestId) {
          return;
        }
        setViewedAirdropsError(getErrorMessage(error, locale));
      } finally {
        if (airdropsViewerRequestIdRef.current === requestId) {
          setViewingAirdropsPhase(null);
        }
      }
    },
    [locale, openAirdropViewer]
  );

  const handleCloseViewAirdrops = () => {
    airdropsViewerRequestIdRef.current += 1;
    closeAirdropViewer();
  };

  const handleAirdropViewerAfterLeave = () => {
    if (airdropViewerDialog?.isOpen !== false) return;
    finishAirdropViewer();
    setViewingAirdropsPhase(null);
    setViewedAirdrops([]);
    setViewedAirdropsError(null);
  };

  if (!canPrepare || !isTokenIdReady) {
    return <></>;
  }

  const tokenDialog = renderTokenDialog({
    plan: distributionPlan,
    confirmedTokenId,
    editState: tokenEditState,
    onConfirm: handleConfirmTokenId,
    onClose: closeTokenEditor,
    onAfterLeave: () => {
      setTokenEditState((current) => (current === "closing" ? null : current));
    },
  });
  if (!confirmedTokenId) {
    return <>{tokenDialog}</>;
  }

  const contract = MEMES_CONTRACT;
  const handleResetSubscriptions = () => {
    if (distributionPlan) {
      resetSubscriptions(contract, confirmedTokenId, distributionPlan.id);
    }
  };

  const canChooseMode = preparation.mode === PreparationMode.Unstarted;
  let processingControl: ReactElement | undefined;
  if (canChooseMode || preparation.mode === PreparationMode.Background) {
    const planId = distributionPlan?.id ?? "";
    const phaseInputs = resolveForgePhaseInputs(phases);
    processingControl = (
      <ProcessAndFinalize
        key={`${planId}:${confirmedTokenId}:${resetCount}`}
        contract={contract}
        claim={Number(confirmedTokenId)}
        plan={planId}
        phaseIds={phaseInputs.phaseIds}
        phaseIssues={phaseInputs}
        manualAction={
          canChooseMode && !showManual ? (
            <Button
              variant="secondary"
              disabled={isResetting}
              onClick={onChooseManual}
            >
              {t(locale, "dropForge.prepareManually")}
            </Button>
          ) : undefined
        }
        onStarted={preparation.refresh}
        disabled={isResetting || isFinalizing}
        onCompleted={() => {
          void refreshOverview(contract, confirmedTokenId);
        }}
      />
    );
  } else if (preparation.mode === undefined) {
    processingControl = preparation.isError ? (
      <button
        type="button"
        className="tw-text-sm tw-text-error"
        onClick={() => void preparation.refresh()}
      >
        {t(locale, "emma.review.preparationLoadError")}
      </button>
    ) : (
      <output className="tw-text-sm tw-text-iron-300">
        {t(locale, "emma.review.preparationLoading")}
      </output>
    );
  }

  const confirmedFooter = (
    <SubscriptionFooterMain
      contract={contract}
      confirmedTokenId={confirmedTokenId}
      distributionPlan={distributionPlan}
      overview={overview}
      isLoadingOverview={isLoadingOverview}
      onRetryOverview={isError ? () => void refetchOverview() : undefined}
      isResetting={isResetting}
      isUploading={isUploading}
      uploadingAirdropsPhase={uploadingAirdropsPhase}
      downloadingAirdropsPhases={downloadingAirdropsPhases}
      isFinalizing={isFinalizing}
      isUploadingToGithub={isUploadingToGithub}
      showGithubModal={showGithubModal}
      githubUploadResult={githubUploadResult}
      githubUploadError={githubUploadError}
      photosDialog={
        photosDialog?.value.tokenId === confirmedTokenId ? photosDialog : null
      }
      airdropUploadDialog={airdropUploadDialog}
      airdropViewerDialog={airdropViewerDialog}
      viewedPhotos={viewedPhotos}
      viewedPhotosError={viewedPhotosError}
      viewedAirdrops={viewedAirdrops}
      viewedAirdropsError={viewedAirdropsError}
      viewingPhotos={viewingPhotos}
      viewingAirdropsPhase={viewingAirdropsPhase}
      onChangeTokenId={() => setTokenEditState("open")}
      onResetSubscriptions={handleResetSubscriptions}
      onShowUploadAirdrops={openAirdropUpload}
      onShowViewAirdrops={(phase) =>
        handleShowViewAirdrops(contract, confirmedTokenId, phase)
      }
      onShowPhotos={(mode) =>
        handleShowPhotos(contract, confirmedTokenId, mode)
      }
      onDownloadAirdrops={(phase) =>
        handleDownloadAirdrops(
          downloadAirdropsCsv,
          contract,
          confirmedTokenId,
          phase
        )
      }
      canShareAirdrops={canSaveAirdropsToDevice}
      onShareAirdrops={(phase) =>
        handleDownloadAirdrops(
          shareAirdropsCsv,
          contract,
          confirmedTokenId,
          phase
        )
      }
      processingControl={processingControl}
      preparationStatus={getPreparationStatus(
        preparation.mode,
        showManual,
        locale
      )}
      showManualFinalize={
        preparation.mode === PreparationMode.Manual ||
        (canChooseMode && showManual)
      }
      onFinalize={() => finalizeDistribution(contract, confirmedTokenId)}
      onUploadToGithub={() => uploadToGithub(contract, confirmedTokenId)}
      onCloseGithubModal={() => setShowGithubModal(false)}
      onSavePhotos={(photos) =>
        handleSavePhotos(contract, confirmedTokenId, photos)
      }
      onUploadAirdrops={handleUploadAirdrops}
      onClosePhotos={handleCloseViewPhotos}
      onCloseUploadAirdrops={closeAirdropUpload}
      onCloseViewAirdrops={handleCloseViewAirdrops}
      onPhotosAfterLeave={handlePhotosAfterLeave}
      onAirdropUploadAfterLeave={finishAirdropUpload}
      onAirdropViewerAfterLeave={handleAirdropViewerAfterLeave}
    />
  );
  return (
    <>
      {tokenDialog}
      {confirmedFooter}
    </>
  );
}
