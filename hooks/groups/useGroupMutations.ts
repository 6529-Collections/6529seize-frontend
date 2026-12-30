import "@/i18n/namespaces/controls-feedback";
import { getBrowserLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { useCallback, useRef } from "react";
import { sha256 } from "js-sha256";
import { getWalletAddress, getWalletRole } from "@/services/auth/auth.utils";
import { useMutation } from "@tanstack/react-query";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import {
  createGroup,
  hideGroup,
  publishGroup,
  validateGroupPayload as validateGroupPayloadLocal,
  toErrorMessage,
} from "@/services/groups/groupMutations";
import type { ValidationResult as GroupValidationResult } from "@/services/groups/groupMutations";

interface SubmitArgs {
  readonly payload: ApiCreateGroup;
  readonly previousGroup?: ApiGroupDetails | null | undefined;
  readonly currentHandle?: string | null | undefined;
  readonly publish?: boolean | undefined;
}

type SubmitResult =
  | {
      readonly ok: true;
      readonly group: ApiGroupFull;
      readonly published: boolean;
    }
  | {
      readonly ok: false;
      readonly reason: "validation" | "auth" | "api" | "busy";
      readonly error: string;
      readonly validation?: GroupValidationResult | undefined;
    };

interface TestArgs {
  readonly payload: ApiCreateGroup;
  readonly nameFallback: string;
}

type TestResult =
  | {
      readonly ok: true;
      readonly group: ApiGroupFull;
    }
  | {
      readonly ok: false;
      readonly reason: "validation" | "auth" | "api" | "busy";
      readonly error: string;
      readonly validation?: GroupValidationResult | undefined;
    };

interface UseGroupMutationsArgs {
  readonly requestAuth: () => Promise<{ success: boolean }>;
  readonly onGroupCreate?: (() => void) | undefined;
}

interface UpdateVisibilityArgs {
  readonly groupId: string;
  readonly visible: boolean;
  readonly oldVersionId?: string | null | undefined;
  readonly skipAuth?: boolean | undefined;
}

type UpdateVisibilityResult =
  | {
      readonly ok: true;
      readonly groupId: string;
      readonly visible: boolean;
      readonly group?: ApiGroupFull | undefined;
    }
  | {
      readonly ok: false;
      readonly reason: "auth" | "api" | "busy";
      readonly error: string;
    };

const resolveOldVersionId = ({
  previousGroup,
  currentHandle,
}: {
  readonly previousGroup?: ApiGroupDetails | null | undefined;
  readonly currentHandle?: string | null | undefined;
}): string | null => {
  if (!previousGroup?.id) {
    return null;
  }

  const previousHandle = previousGroup.created_by?.handle;
  if (!previousHandle || !currentHandle) {
    return null;
  }

  return previousHandle.toLowerCase() === currentHandle.toLowerCase()
    ? previousGroup.id
    : null;
};

export const useGroupMutations = ({
  requestAuth,
  onGroupCreate,
}: UseGroupMutationsArgs) => {
  const submitting = useRef(false);
  const pendingPublication = useRef<{
    fingerprint: string;
    group: ApiGroupFull;
  } | null>(null);
  const createGroupMutation = useMutation({
    mutationFn: async ({
      payload,
      nameOverride,
    }: {
      readonly payload: ApiCreateGroup;
      readonly nameOverride?: string | undefined;
    }) => await createGroup({ payload, nameOverride }),
  });

  const publishGroupMutation = useMutation({
    mutationFn: async ({
      id,
      oldVersionId,
    }: {
      readonly id: string;
      readonly oldVersionId: string | null;
    }) => await publishGroup({ id, oldVersionId }),
  });

  const hideGroupMutation = useMutation({
    mutationFn: async (groupId: string) => await hideGroup({ id: groupId }),
  });

  const testGroupMutation = useMutation({
    mutationFn: async ({
      payload,
      nameOverride,
    }: {
      readonly payload: ApiCreateGroup;
      readonly nameOverride?: string | undefined;
    }) => await createGroup({ payload, nameOverride }),
  });

  const updateVisibility = useCallback(
    async ({
      groupId,
      visible,
      oldVersionId = null,
      skipAuth = false,
    }: UpdateVisibilityArgs): Promise<UpdateVisibilityResult> => {
      const isPublishing = visible;
      const isPending = isPublishing
        ? publishGroupMutation.isPending
        : hideGroupMutation.isPending;

      if (isPending) {
        return {
          ok: false,
          reason: "busy",
          error: t(getBrowserLocale(), "controlsFeedback.group.busy"),
        };
      }

      if (!skipAuth) {
        const authResult = await requestAuth();
        if (!authResult.success) {
          return {
            ok: false,
            reason: "auth",
            error: t(getBrowserLocale(), "controlsFeedback.group.cancelled"),
          };
        }
      }

      let updatedGroup: ApiGroupFull | undefined;
      try {
        if (visible) {
          updatedGroup = await publishGroupMutation.mutateAsync({
            id: groupId,
            oldVersionId,
          });
          onGroupCreate?.();
        } else {
          await hideGroupMutation.mutateAsync(groupId);
        }
      } catch (error) {
        return {
          ok: false,
          reason: "api",
          error: toErrorMessage(error),
        };
      }

      return {
        ok: true,
        groupId,
        visible,
        ...(updatedGroup ? { group: updatedGroup } : {}),
      };
    },
    [hideGroupMutation, onGroupCreate, publishGroupMutation, requestAuth]
  );

  const submit = useCallback(
    async ({
      payload,
      previousGroup = null,
      currentHandle = null,
      publish = true,
    }: SubmitArgs): Promise<SubmitResult> => {
      if (
        submitting.current ||
        createGroupMutation.isPending ||
        publishGroupMutation.isPending
      ) {
        return {
          ok: false,
          reason: "busy",
          error: t(getBrowserLocale(), "controlsFeedback.group.busy"),
        };
      }

      const trimmedName = payload.name.trim();
      if (!trimmedName.length) {
        return {
          ok: false,
          reason: "validation",
          error: t(getBrowserLocale(), "controlsFeedback.group.name"),
        };
      }

      const validation = validateGroupPayloadLocal(payload);
      if (!validation.valid) {
        return {
          ok: false,
          reason: "validation",
          error: t(getBrowserLocale(), "controlsFeedback.group.configuration"),
          validation,
        };
      }

      submitting.current = true;
      try {
        const authResult = await requestAuth();
        if (!authResult.success) {
          return {
            ok: false,
            reason: "auth",
            error: t(getBrowserLocale(), "controlsFeedback.group.cancelled"),
          };
        }

        const oldVersionId = resolveOldVersionId({
          previousGroup,
          currentHandle,
        });
        const fingerprint = sha256(
          JSON.stringify([
            getWalletAddress()?.toLowerCase(),
            getWalletRole(),
            currentHandle?.toLowerCase(),
            oldVersionId,
            { ...payload, name: trimmedName },
          ])
        );
        if (
          pendingPublication.current?.fingerprint !== fingerprint ||
          !publish
        ) {
          pendingPublication.current = null;
        }
        let created: ApiGroupFull;
        try {
          created =
            pendingPublication.current?.group ??
            (await createGroupMutation.mutateAsync({
              payload,
              nameOverride: trimmedName,
            }));
          if (publish)
            pendingPublication.current = { fingerprint, group: created };
        } catch (error) {
          return {
            ok: false,
            reason: "api",
            error: toErrorMessage(error),
          };
        }

        if (!publish) {
          return {
            ok: true,
            group: created,
            published: false,
          };
        }

        const visibilityResult = await updateVisibility({
          groupId: created.id,
          visible: true,
          oldVersionId,
          skipAuth: true,
        });

        if (!visibilityResult.ok) {
          return {
            ok: false,
            reason: visibilityResult.reason,
            error: visibilityResult.error,
          };
        }

        pendingPublication.current = null;
        return {
          ok: true,
          group: visibilityResult.group ?? created,
          published: true,
        };
      } finally {
        submitting.current = false;
      }
    },
    [createGroupMutation, publishGroupMutation, requestAuth, updateVisibility]
  );

  const runTest = useCallback(
    async ({ payload, nameFallback }: TestArgs): Promise<TestResult> => {
      if (testGroupMutation.isPending) {
        return {
          ok: false,
          reason: "busy",
          error: t(getBrowserLocale(), "controlsFeedback.group.testing"),
        };
      }

      const trimmedName = payload.name.trim();
      const effectiveName = trimmedName.length ? trimmedName : nameFallback;

      const validation = validateGroupPayloadLocal(payload);
      if (!validation.valid) {
        return {
          ok: false,
          reason: "validation",
          error: t(getBrowserLocale(), "controlsFeedback.group.configuration"),
          validation,
        };
      }

      const authResult = await requestAuth();
      if (!authResult.success) {
        return {
          ok: false,
          reason: "auth",
          error: t(getBrowserLocale(), "controlsFeedback.group.cancelled"),
        };
      }

      try {
        const created = await testGroupMutation.mutateAsync({
          payload,
          nameOverride: effectiveName,
        });
        return {
          ok: true,
          group: created,
        };
      } catch (error) {
        return {
          ok: false,
          reason: "api",
          error: toErrorMessage(error),
        };
      }
    },
    [requestAuth, testGroupMutation]
  );

  return {
    validate: validateGroupPayloadLocal,
    submit,
    runTest,
    updateVisibility,
    isSubmitting:
      createGroupMutation.isPending || publishGroupMutation.isPending,
    isTesting: testGroupMutation.isPending,
    isUpdatingVisibility:
      publishGroupMutation.isPending || hideGroupMutation.isPending,
  };
};
