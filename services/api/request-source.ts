import { publicEnv } from "@/config/env";
import { getApiBase } from "./api-endpoints";
import { getAuthJwt, getStagingAuth } from "../auth/auth.utils";

export type ApiRequestOrigin = "api" | "app";

/** Header sets whose Authorization is the stored session this module added. */
const storedSessionHeaders = new WeakSet<Record<string, string>>();

const hasOwnAuthorization = (headers?: Record<string, string>): boolean =>
  Object.keys(headers ?? {}).some(
    (key) => key.toLowerCase() === "authorization"
  );

export const getHeaders = (
  headers?: Record<string, string>,
  contentType: boolean = true,
  includeWalletAuth: boolean = true
) => {
  const apiAuth = getStagingAuth();
  const walletAuth = includeWalletAuth ? getAuthJwt() : null;
  const result: Record<string, string> = {
    ...(contentType ? { "Content-Type": "application/json" } : {}),
    ...(apiAuth ? { "x-6529-auth": apiAuth } : {}),
    ...(walletAuth ? { Authorization: `Bearer ${walletAuth}` } : {}),
    ...(headers ?? {}),
  };
  if (walletAuth && !hasOwnAuthorization(headers)) {
    storedSessionHeaders.add(result);
  }
  return result;
};

export const buildUrl = (
  endpoint: string,
  params?: Record<string, string>,
  transformParams?: (params: Record<string, string>) => Record<string, string>,
  requestOrigin: ApiRequestOrigin = "api"
): string => {
  const path = `/api/${endpoint}`;
  const apiEndpoint =
    requestOrigin === "app" ? publicEnv.BASE_ENDPOINT : getApiBase();
  let url = `${apiEndpoint}${path}`;

  if (params) {
    const queryParams = new URLSearchParams();
    const processedParams = transformParams ? transformParams(params) : params;
    Object.entries(processedParams).forEach(([key, value]) => {
      queryParams.set(key, value);
    });
    const queryString = queryParams.toString();
    url += `?${queryString}`;
  }

  return url;
};

export const usesStoredSession = (headers: Record<string, string>) =>
  storedSessionHeaders.has(headers);
