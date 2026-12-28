import { useContext, useEffect, useRef, useState, type RefObject } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { desktopWaveUnavailable } from "@/lib/chain-waves/waveCreateWriters";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { getCreateNewWaveBody } from "@/helpers/waves/create-wave.helpers";
import { getCreateWaveDisplayMetadataRequests } from "@/helpers/waves/wave-metadata.helpers";
import { getWaveShareUrl } from "@/helpers/waves/wave-share-link.helpers";
import { useGroupMutations } from "@/hooks/groups/useGroupMutations";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useWaveCreationOnChain } from "@/hooks/useWavesMovePhase";
import { createWaveMetadata } from "@/services/api/waves-v2-api";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import type { CreateDropConfig } from "@/entities/IDrop";
import type { CreateWaveConfig } from "@/types/waves.types";
import { useRouter } from "next/navigation";
import { hasPendingInlineImageUploadDrop } from "@/helpers/waves/inline-image-upload.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-creation";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-creation-settings";
import "@/i18n/namespaces/chain-identity";
import type { CreateWaveDescriptionHandles } from "../description/CreateWaveDescription";
import { getCreateWaveDropRequest } from "../services/createWaveDropRequest";
import { multiPartUpload } from "../services/multiPartUpload";
import { useChainWaveCreate } from "./useChainWaveCreate";
import {
  getAdminGroupId,
  WaveAdminGroupError,
} from "../services/waveGroupService";
import { getWaveGroupValidationRequest } from "@/helpers/waves/wave-group-validation.helpers";
import { networkGroupIssue } from "../groups/networkWaveGroups";
import { validateWaveGroups } from "@/services/api/wave-group-validation-api";
import { useSubwaveAccessConfirmation } from "@/components/waves/hooks/useSubwaveAccessConfirmation";
import {
  isRejectedCompetitionCommand,
  newCompetitionRequestKey,
} from "@/helpers/competition.helpers";
import { commonApiPost } from "@/services/api/common-api";
import type { ApiCreateWaveMetadataRequest } from "@/generated/models/ApiCreateWaveMetadataRequest";
import type { ApiCreateWaveHubRequest } from "@/generated/models/ApiCreateWaveHubRequest";
import type { ApiWaveV3 } from "@/generated/models/ApiWaveV3";

interface UseCreateWaveSubmissionParams {
  readonly config: CreateWaveConfig;
  readonly descriptionRef: RefObject<CreateWaveDescriptionHandles | null>;
  readonly onSuccess?: (() => void) | undefined;
  readonly parentWaveId?: string | null | undefined;
  readonly parentAdminGroupId?: string | null | undefined;
  /**
   * Leaves the form when a wave is made on the 6529 Network that 6529.io
   * doesn't list yet, where `onSuccess` doesn't close it: a filled-in form
   * left open could make a second, paid wave.
   */
  readonly onLeave?: (() => void) | undefined;
}

const WAVE_CREATION_FAILURE = "competitions.waveCreationFailure";

const getAdminGroupErrorToast = (error: unknown, locale: SupportedLocale) => {
  if (!(error instanceof WaveAdminGroupError)) {
    return {
      type: "error" as const,
      title: t(locale, "waves.create.groups.error.createAdmin.title"),
      description: t(
        locale,
        "waves.create.groups.error.createAdmin.description"
      ),
      details: getToastErrorDetails(
        error,
        t(locale, "waves.create.groups.error.fallbackDetails")
      ),
    };
  }

  if (error.reason === "missing-primary-wallet") {
    return {
      type: "error" as const,
      title: t(locale, "waves.create.groups.error.missingWallet.title"),
      description: t(
        locale,
        "waves.create.groups.error.missingWallet.description"
      ),
    };
  }

  const isPublishFailure = error.reason === "publish-personal-group";

  return {
    type: "error" as const,
    title: t(
      locale,
      isPublishFailure
        ? "waves.create.groups.error.publishAdmin.title"
        : "waves.create.groups.error.createAdmin.title"
    ),
    description: t(
      locale,
      isPublishFailure
        ? "waves.create.groups.error.publishAdmin.description"
        : "waves.create.groups.error.createAdmin.description"
    ),
    details: getToastErrorDetails(
      error.cause,
      t(locale, "waves.create.groups.error.fallbackDetails")
    ),
  };
};

export function useCreateWaveSubmission({
  config,
  descriptionRef,
  onSuccess,
  parentWaveId,
  parentAdminGroupId,
  onLeave,
}: UseCreateWaveSubmissionParams) {
  const router = useRouter();
  const { isApp } = useDeviceInfo();
  const locale = useBrowserLocale();
  const subwaveAccessConfirmation = useSubwaveAccessConfirmation();
  const { requestAuth, setToast, connectedProfile } = useContext(AuthContext);
  const { waitAndInvalidateDrops, onWaveCreated, onGroupCreate } = useContext(
    ReactQueryWrapperContext
  );
  // From the switch-on, new waves are made on the 6529 Network.
  const onChain = useWaveCreationOnChain();
  const inDesktop = useIsDesktopBrowserWallet();
  const desktopUnsupported = onChain && desktopWaveUnavailable(inDesktop);
  const chainCreate = useChainWaveCreate();
  const [submitting, setSubmitting] = useState(false);
  const submissionInProgressRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const nativeHubRequest = useRef<ApiCreateWaveHubRequest | null>(null);
  const nativeDisplayMetadata = useRef<ApiCreateWaveMetadataRequest[]>([]);
  const [showDropError, setShowDropError] = useState(false);
  const { submit: submitInlineGroup } = useGroupMutations({
    requestAuth,
    onGroupCreate,
  });
  const finishSubmitting = () => {
    submissionInProgressRef.current = false;
    setSubmitting(false);
  };
  const showWaveCreatedToast = (waveId: string) => {
    const copyWaveLink = async (): Promise<void> => {
      try {
        await navigator.clipboard.writeText(
          getWaveShareUrl({ waveId, isDirectMessage: false })
        );
        setToast({
          type: "success",
          message: t(locale, "waves.create.quick.copied"),
        });
      } catch (error: unknown) {
        setToast({
          type: "error",
          title: t(locale, "waves.create.quick.copyFailed"),
          details: getToastErrorDetails(error),
        });
      }
    };
    setToast({
      type: "success",
      title: t(locale, "waves.create.quick.successTitle"),
      description: t(locale, "waves.create.quick.successDescription"),
      autoClose: 12000,
      action: {
        label: t(locale, "waves.create.quick.copyLink"),
        onClick: () => {
          void copyWaveLink();
        },
      },
    });
  };

  const onHaveDropToSubmitChange = (haveDrop: boolean) => {
    if (haveDrop) {
      setShowDropError(false);
    }
  };

  const onInlineGroupCreate = async (
    payload: ApiCreateGroup
  ): Promise<ApiGroupFull | null> => {
    if (onChain) {
      // A new wave can use only groups already on the 6529 Network.
      setToast({
        type: "error",
        message: t(locale, "chainIdentity.waves.create.groupCreateOff"),
      });
      return null;
    }
    const result = await submitInlineGroup({
      payload,
      currentHandle: connectedProfile?.handle ?? null,
    });

    if (!result.ok) {
      if (result.reason !== "auth") {
        setToast({
          type: "error",
          title: t(locale, "network.groupFilter.createErrorTitle"),
          description: t(locale, "network.groupFilter.createErrorDescription"),
          details: result.error,
        });
      }
      return null;
    }

    setToast({
      title: t(locale, "waves.creationSettings.groups.attached"),
      type: "success",
    });

    return result.group;
  };

  const getDescriptionForReview = (): CreateDropConfig | null => {
    const drop = descriptionRef.current?.getDropSnapshot() ?? null;
    if (
      !drop?.parts.some(
        (part) =>
          !!part.content?.trim() ||
          part.media.length > 0 ||
          (part.uploaded_attachments?.length ?? 0) > 0 ||
          (part.attachments?.length ?? 0) > 0 ||
          !!part.quoted_drop
      )
    ) {
      setShowDropError(true);
      return null;
    }
    if (hasPendingInlineImageUploadDrop(drop)) {
      setToast({
        message: t(locale, "waves.create.review.uploadsPending"),
        type: "error",
      });
      return null;
    }
    setShowDropError(false);
    return drop;
  };

  const validateRestrictedAccess = async (
    configuredAdminGroupId: string | null
  ): Promise<boolean> => {
    let groupValidation;
    try {
      const issue = onChain ? await networkGroupIssue(config) : null;
      if (issue) {
        setToast({
          type: "error",
          title: t(locale, WAVE_CREATION_FAILURE),
          description: t(locale, issue),
        });
        return false;
      }
      if (config.groups.canView === null) return true;
      groupValidation = await validateWaveGroups(
        getWaveGroupValidationRequest({
          groups: {
            ...config.groups,
            admin: configuredAdminGroupId,
          },
          waveType: config.overview.type,
          chatEnabled: config.chat.enabled,
          includeAuthenticatedUserAsAdmin: true,
        })
      );
    } catch {
      setToast({
        type: "error",
        title: t(locale, "waves.create.groups.validation.unavailableTitle"),
        description: t(locale, "waves.create.groups.validation.unavailable"),
      });
      return false;
    }
    if (!groupValidation.valid) {
      setToast({
        type: "error",
        title: t(locale, "waves.create.groups.validation.invalidTitle"),
        description: t(
          locale,
          "waves.create.groups.validation.invalidDescription"
        ),
      });
      return false;
    }
    return true;
  };

  const createNativeHub = async (
    waveBody: ReturnType<typeof getCreateNewWaveBody>,
    displayMetadataRequests: ApiCreateWaveMetadataRequest[],
    adminGroupId: string
  ): Promise<void> => {
    if (!nativeHubRequest.current) {
      nativeDisplayMetadata.current = displayMetadataRequests;
      nativeHubRequest.current = {
        idempotency_key: newCompetitionRequestKey(),
        name: waveBody.name,
        picture: waveBody.picture,
        description_drop: waveBody.description_drop,
        visibility: waveBody.visibility,
        chat: waveBody.chat,
        admin_group: { group_id: adminGroupId },
        admin_drop_deletion_enabled: config.drops.adminCanDeleteDrops,
        ...(parentWaveId ? { parent_wave_id: parentWaveId } : {}),
      };
    }
    const hub = await commonApiPost<ApiCreateWaveHubRequest, ApiWaveV3>({
      endpoint: "v3/waves",
      body: nativeHubRequest.current,
      errorMode: "structured",
    });
    if (nativeDisplayMetadata.current.length > 0) {
      try {
        await Promise.all(
          nativeDisplayMetadata.current.map((body) =>
            createWaveMetadata({ waveId: hub.id, body })
          )
        );
      } catch {
        setToast({
          type: "warning",
          message: t(locale, "competitions.hubDisplayFailure"),
        });
      }
    }
    const destination = getWaveRoute({
      waveId: hub.id,
      isDirectMessage: false,
      isApp,
    });
    nativeHubRequest.current = null;
    nativeDisplayMetadata.current = [];
    void waitAndInvalidateDrops();
    onWaveCreated();
    onSuccess?.();
    showWaveCreatedToast(hub.id);
    finishSubmitting();
    if (isApp) router.replace(destination);
    else router.push(destination);
  };

  /**
   * Makes the wave on the 6529 Network. No personal admin group is made:
   * with none chosen, only the creator manages the wave. Once a block holds
   * it the draft is cleared, and the page opens the wave when 6529.io lists
   * it.
   */
  const completeOnChain = async (drop: CreateDropConfig): Promise<void> => {
    const result = await chainCreate.create({
      config,
      drop,
      parentWaveId: parentWaveId ?? null,
    });
    if (!mounted.current) {
      return;
    }
    if (result.kind === "failed") {
      if (result.message !== null) {
        setToast({
          type: "error",
          title: t(locale, WAVE_CREATION_FAILURE),
          description: result.message,
        });
      }
      finishSubmitting();
      return;
    }
    const openWave = (waveId: string) => () => {
      const destination = getWaveRoute({
        waveId,
        isDirectMessage: false,
        isApp,
      });
      if (isApp) router.replace(destination);
      else router.push(destination);
    };
    if (result.kind === "pending") {
      const txId = result.txId;
      if (txId && isTransactionsPageOn()) {
        // Its transaction's page reads the chain, in any browser.
        setToast({
          type: "warning",
          message: result.message,
          autoClose: false,
          action: {
            label: t(locale, "chainIdentity.waves.create.seeIt"),
            onClick: () => router.push(`/transactions/${txId}`),
          },
        });
      } else {
        setToast({ type: "warning", message: result.message });
      }
      finishSubmitting();
      return;
    }
    if (result.kind === "lastMade") {
      // Good news, not a failure: the form stays for another wave.
      setToast({
        type: "success",
        message: result.message,
        autoClose: false,
        action: {
          label: t(locale, "chainIdentity.waves.create.open"),
          onClick: openWave(result.waveId),
        },
      });
      finishSubmitting();
      return;
    }
    const open = openWave(result.waveId);
    void waitAndInvalidateDrops();
    onWaveCreated();
    onSuccess?.();
    finishSubmitting();
    if (!result.opened) {
      setToast({
        type: "success",
        message: t(locale, "chainIdentity.waves.create.notCopiedYet"),
        autoClose: false,
        action: {
          label: t(locale, "chainIdentity.waves.create.open"),
          onClick: open,
        },
      });
      onLeave?.();
      return;
    }
    showWaveCreatedToast(result.waveId);
    open();
  };

  const prepareWaveSubmission = async (
    drop: CreateDropConfig,
    adminGroupId: string
  ) => {
    // The wave's opening drop is chat; only decision entries keep originals.
    const dropRequest = await getCreateWaveDropRequest(
      drop,
      ApiMediaUploadPurpose.Chat
    );
    const picture = config.overview.image
      ? await multiPartUpload({ file: config.overview.image, path: "wave" })
      : null;

    const submissionConfig: CreateWaveConfig = {
      ...config,
      groups: {
        ...config.groups,
        admin: adminGroupId,
      },
    };
    const waveBody = getCreateNewWaveBody({
      config: submissionConfig,
      picture: picture?.url ?? null,
      drop: dropRequest,
      parentWaveId,
    });
    const displayMetadataRequests = getCreateWaveDisplayMetadataRequests({
      display: submissionConfig.display,
      waveType: submissionConfig.overview.type,
      ongoingRanking: submissionConfig.dates.ongoingRanking ?? false,
    });
    return { waveBody, displayMetadataRequests };
  };

  const onComplete = async (): Promise<void> => {
    if (submissionInProgressRef.current) {
      return;
    }

    submissionInProgressRef.current = true;
    setSubmitting(true);

    if (onChain && desktopWaveUnavailable(inDesktop)) {
      setToast({
        type: "error",
        title: t(locale, WAVE_CREATION_FAILURE),
        description: t(locale, "chainIdentity.waves.create.inDesktop"),
      });
      finishSubmitting();
      return;
    }

    try {
      const { success } = await requestAuth();
      if (!success) {
        finishSubmitting();
        return;
      }

      const drop = getDescriptionForReview();
      if (!drop) {
        finishSubmitting();
        return;
      }

      const configuredAdminGroupId =
        config.groups.admin ?? parentAdminGroupId ?? null;
      if (!(await validateRestrictedAccess(configuredAdminGroupId))) {
        finishSubmitting();
        return;
      }

      const parentAccessConfirmed =
        await subwaveAccessConfirmation.confirmSubwaveAccess({
          parentWaveId,
          viewGroupId: config.groups.canView,
        });
      if (!parentAccessConfirmed) {
        finishSubmitting();
        return;
      }

      if (onChain) {
        await completeOnChain(drop);
        return;
      }

      const adminGroupId = await getAdminGroupId({
        adminGroupId: configuredAdminGroupId,
        primaryWallet: connectedProfile?.primary_wallet,
        handle: connectedProfile?.handle ?? undefined,
        onError: (error) => {
          setToast(getAdminGroupErrorToast(error, locale));
        },
      });
      if (!adminGroupId) {
        finishSubmitting();
        return;
      }

      const { waveBody, displayMetadataRequests } = await prepareWaveSubmission(
        drop,
        adminGroupId
      );

      await createNativeHub(waveBody, displayMetadataRequests, adminGroupId);
    } catch (error) {
      if (isRejectedCompetitionCommand(error)) {
        nativeHubRequest.current = null;
      }
      setToast({
        type: "error",
        title: t(locale, WAVE_CREATION_FAILURE),
        description: nativeHubRequest.current
          ? t(locale, "competitions.hubRetry")
          : t(locale, "competitions.tryAgain"),
        details: getToastErrorDetails(error),
      });
      finishSubmitting();
    }
  };

  return {
    submitting,
    onChain,
    desktopUnsupported,
    chainStage: chainCreate.stage,
    waveReceipt: chainCreate.waveReceipt,
    showDropError,
    onHaveDropToSubmitChange,
    onInlineGroupCreate,
    onComplete,
    getDescriptionForReview,
    subwaveAccessConfirmation,
  };
}
