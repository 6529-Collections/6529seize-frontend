import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useIdentityContent } from "@/components/user/identity-page/useIdentityContent";
import type { CicStatement } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { commonApiFetch } from "@/services/api/common-api";
import { statementSources } from "./utils/statement-sources";

export function useProfileStatements(profile: ApiIdentity) {
  const hasHydrated = useHasHydrated();
  const params = useParams();
  const user = params["user"]?.toString().toLowerCase();
  const { content, isResolved, readFailure } = useIdentityContent(profile);
  const { data, isLoading, isFetching, isError, refetch } = useQuery<
    CicStatement[]
  >({
    queryKey: [QueryKey.PROFILE_CIC_STATEMENTS, user],
    queryFn: async () => {
      if (!user) return [];
      return await commonApiFetch<CicStatement[]>({
        endpoint: `profiles/${user}/cic/statements`,
      });
    },
    enabled: !!user,
  });
  const statements = hasHydrated && !isError ? data : undefined;
  const sources = useMemo(
    () => statementSources(content, statements ?? []),
    [content, statements]
  );
  return {
    ...sources,
    networkFailure: statements === undefined ? undefined : readFailure,
    isReady: isResolved && statements !== undefined,
    isLoading: hasHydrated ? isLoading : Boolean(user),
    isError: hasHydrated && isError,
    isFetching,
    refetch,
  };
}
