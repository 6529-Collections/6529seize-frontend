import { toIdentityPathSegment } from "./identity-path-segment";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { commonApiFetch } from "@/services/api/common-api";

type IdentityQueryOptionsParams = {
  readonly handleOrWallet: string | null | undefined;
  readonly headers?: Record<string, string> | undefined;
};

export const getIdentityQueryKey = (
  handleOrWallet: string | null | undefined
) => [QueryKey.PROFILE, handleOrWallet?.toLowerCase()] as const;

export const getIdentityQueryOptions = ({
  handleOrWallet,
  headers,
}: IdentityQueryOptionsParams) => ({
  queryKey: getIdentityQueryKey(handleOrWallet),
  queryFn: async () => {
    if (handleOrWallet === null || handleOrWallet === undefined) {
      throw new Error("Cannot fetch identity without a handle or wallet");
    }
    const segment = toIdentityPathSegment(handleOrWallet);
    if (segment === null) {
      throw new Error("Cannot fetch identity for a dot segment");
    }

    return await commonApiFetch<ApiIdentity>({
      endpoint: `identities/${segment}`,
      ...(headers === undefined ? {} : { headers }),
    });
  },
});
