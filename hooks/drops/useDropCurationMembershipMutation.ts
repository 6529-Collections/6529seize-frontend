"use client";

import type { SupportedLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import { useAuth } from "@/components/auth/Auth";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import { apiUrl } from "@/services/api/api-endpoints";
import type { ApiCurationDropsPage } from "@/generated/models/ApiCurationDropsPage";
import type { ApiDropCurationRequest } from "@/generated/models/ApiDropCurationRequest";
import { commonApiDeleteWithBody } from "@/services/api/common-api";
import { getAuthJwt, getStagingAuth } from "@/services/auth/auth.utils";
import {
  type InfiniteData,
  type QueryKey as TanStackQueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useContext } from "react";
import {
  getDropCurationsQueryKey,
  type DropCurationMembership,
} from "./useDropCurations";

type DropCurationMembershipAction = "add" | "remove";

interface DropCurationMembershipMutationOptions {
  readonly suppressToast?: boolean | undefined;
  readonly successMessage?: string | undefined;
}

interface DropCurationMembershipMutationVariables {
  readonly curationId: string;
  readonly action: DropCurationMembershipAction;
  readonly options?: DropCurationMembershipMutationOptions | undefined;
}

type DropCurationMembershipMutationContext = {
  readonly previousCurations?: DropCurationMembership[] | undefined;
  readonly previousCurationDrops?:
    | [TanStackQueryKey, InfiniteData<ApiCurationDropsPage> | undefined][]
    | undefined;
};

const isTargetCurationDropsQuery = ({
  queryKey,
  waveId,
  curationId,
}: {
  readonly queryKey: TanStackQueryKey;
  readonly waveId: string;
  readonly curationId: string;
}): boolean => {
  const params = queryKey[1];
  if (
    queryKey[0] !== QueryKey.DROPS ||
    params === null ||
    typeof params !== "object"
  ) {
    return false;
  }

  const queryParams = params as Record<string, unknown>;
  return (
    queryParams["context"] === "wave-curation-drops" &&
    queryParams["waveId"] === waveId &&
    queryParams["curationId"] === curationId
  );
};

const getDropCurationMembershipEndpoint = (dropId: string): string =>
  apiUrl(`/api/drops/${dropId}/curations`);

const getDropCurationMembershipHeaders = (): Record<string, string> => {
  const apiAuth = getStagingAuth();
  const walletAuth = getAuthJwt();

  return {
    "Content-Type": "application/json",
    ...(apiAuth ? { "x-6529-auth": apiAuth } : {}),
    ...(walletAuth ? { Authorization: `Bearer ${walletAuth}` } : {}),
  };
};

const REQUEST_FAILED = "Request failed.";

const getErrorMessageFromResponse = async (
  response: Response
): Promise<string> => {
  const fallbackErrorMessage = response.statusText || REQUEST_FAILED;

  try {
    const rawContent = await response.text();
    if (!rawContent) {
      return fallbackErrorMessage;
    }

    try {
      const parsedBody = JSON.parse(rawContent) as Record<string, unknown>;
      if (typeof parsedBody["error"] === "string") {
        return parsedBody["error"];
      }
      if (typeof parsedBody["message"] === "string") {
        return parsedBody["message"];
      }
    } catch {
      return rawContent;
    }

    return rawContent;
  } catch {
    return fallbackErrorMessage;
  }
};

export const addDropToCuration = async ({
  dropId,
  body,
}: {
  readonly dropId: string;
  readonly body: ApiDropCurationRequest;
}): Promise<void> => {
  const response = await fetch(getDropCurationMembershipEndpoint(dropId), {
    method: "POST",
    headers: getDropCurationMembershipHeaders(),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessageFromResponse(response));
  }
};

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

const getCurationMembershipErrorMessage = (
  locale: SupportedLocale,
  error: unknown,
  action: DropCurationMembershipAction
): string => {
  const fallbackErrorMessage =
    action === "add"
      ? t(locale, "waveDropControls.curation.addFailed")
      : t(locale, "waveDropControls.curation.removeFailed");
  const errorMessage = getErrorMessage(error, fallbackErrorMessage);

  if (isPermissionErrorMessage(errorMessage)) {
    return action === "add"
      ? t(locale, "waveDropControls.curation.addForbidden")
      : t(locale, "waveDropControls.curation.removeForbidden");
  }

  return errorMessage === REQUEST_FAILED
    ? t(locale, "waveDropControls.curation.requestFailed")
    : errorMessage;
};

export function useDropCurationMembershipMutation({
  dropId,
  waveId,
}: {
  readonly dropId: string;
  readonly waveId: string;
}) {
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const auth = useAuth();
  const { setToast } = auth;
  const hasProfileSession = canReplyFromSession(auth);

  const mutation = useMutation<
    void,
    Error,
    DropCurationMembershipMutationVariables,
    DropCurationMembershipMutationContext
  >({
    mutationFn: async ({ curationId, action }) => {
      const body: ApiDropCurationRequest = {
        curation_id: curationId,
      };

      if (action === "add") {
        await addDropToCuration({
          dropId,
          body,
        });
        return;
      }

      await commonApiDeleteWithBody<ApiDropCurationRequest, void>({
        endpoint: `drops/${dropId}/curations`,
        body,
      });
    },
    onMutate: async ({ curationId, action }) => {
      const curationDropsFilter =
        action === "remove"
          ? {
              predicate: ({ queryKey }: { queryKey: TanStackQueryKey }) =>
                isTargetCurationDropsQuery({
                  queryKey,
                  waveId,
                  curationId,
                }),
            }
          : null;

      await queryClient.cancelQueries({
        queryKey: getDropCurationsQueryKey(dropId),
      });
      if (curationDropsFilter) {
        await queryClient.cancelQueries(curationDropsFilter);
      }

      const previousCurations = queryClient.getQueryData<
        DropCurationMembership[]
      >(getDropCurationsQueryKey(dropId));
      const previousCurationDrops = curationDropsFilter
        ? queryClient.getQueriesData<InfiniteData<ApiCurationDropsPage>>(
            curationDropsFilter
          )
        : undefined;

      queryClient.setQueryData<DropCurationMembership[]>(
        getDropCurationsQueryKey(dropId),
        (current) =>
          current?.map((curation) =>
            curation.id === curationId
              ? {
                  ...curation,
                  drop_included: action === "add",
                }
              : curation
          ) ?? current
      );

      if (curationDropsFilter) {
        queryClient.setQueriesData<InfiniteData<ApiCurationDropsPage>>(
          curationDropsFilter,
          (current) =>
            current
              ? {
                  ...current,
                  pages: current.pages.map((page) => ({
                    ...page,
                    data: page.data.filter((drop) => drop.id !== dropId),
                  })),
                }
              : current
        );
      }

      return { previousCurations, previousCurationDrops };
    },
    onSuccess: (_data, variables) => {
      if (!variables.options?.suppressToast) {
        setToast({
          type: "success",
          message:
            variables.options?.successMessage ??
            (variables.action === "add"
              ? t(locale, "waveDropControls.curation.added")
              : t(locale, "waveDropControls.curation.removed")),
        });
      }
      invalidateDrops();
    },
    onError: (error, variables, context) => {
      if (context?.previousCurations !== undefined) {
        queryClient.setQueryData(
          getDropCurationsQueryKey(dropId),
          context.previousCurations
        );
      }
      for (const [queryKey, data] of context?.previousCurationDrops ?? []) {
        queryClient.setQueryData(queryKey, data);
      }

      if (!variables.options?.suppressToast) {
        setToast({
          type: "error",
          message: getCurationMembershipErrorMessage(
            locale,
            error,
            variables.action
          ),
        });
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: getDropCurationsQueryKey(dropId),
      });
    },
  });

  return {
    updateMembership: (
      curationId: string,
      action: DropCurationMembershipAction,
      options?: DropCurationMembershipMutationOptions
    ) => {
      if (hasProfileSession) mutation.mutate({ curationId, action, options });
    },
    updateMembershipAsync: (
      curationId: string,
      action: DropCurationMembershipAction,
      options?: DropCurationMembershipMutationOptions
    ) =>
      hasProfileSession
        ? mutation.mutateAsync({ curationId, action, options })
        : Promise.reject(
            new Error(t(locale, "waveDropControls.curation.signIn"))
          ),
    isPending: mutation.isPending,
    pendingCurationId: mutation.isPending
      ? mutation.variables.curationId
      : null,
  };
}
