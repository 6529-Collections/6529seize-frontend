import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiXTdhTokensPage } from "@/generated/models/ApiXTdhTokensPage";
import { commonApiFetch } from "@/services/api/common-api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

interface UseXtdhTokensQueryProps {
  readonly identity: string;
  readonly page: number;
  readonly pageSize: number;
  readonly contract?: string | null | undefined;
  readonly enabled?: boolean | undefined;
}

export const useXtdhTokensQuery = ({
  identity,
  page,
  pageSize,
  contract,
  enabled = true,
}: UseXtdhTokensQueryProps) => {
  return useQuery<ApiXTdhTokensPage>({
    queryKey: [QueryKey.XTDH_TOKENS, identity, page, pageSize, contract],
    queryFn: async () => {
      const params: Record<string, string> = {
        identity,
        page: page.toString(),
        page_size: pageSize.toString(),
      };

      if (contract) {
        params["contract"] = contract;
      }

      return await commonApiFetch<ApiXTdhTokensPage>({
        endpoint: "xtdh/tokens",
        params,
      });
    },
    placeholderData: keepPreviousData,
    enabled,
  });
};
