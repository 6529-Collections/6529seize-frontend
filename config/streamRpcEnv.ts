import "server-only";
import { z } from "zod";

import { getStreamRpcUrlSetting } from "./serverEnv";

/**
 * The public Sepolia endpoint the server reads 6529 Stream through when
 * STREAM_RPC_URL is not set. It serves logs back to the instance's start block;
 * the server caches its answers, so visitors never call it from the browser.
 */
const DEFAULT_STREAM_RPC_URL = "https://sepolia.gateway.tenderly.co";

/**
 * Tried after the default when STREAM_RPC_URL is not set: the public gateways
 * rate-limit in bursts, and this one serves log ranges up to 50,000 blocks.
 */
const DEFAULT_STREAM_FALLBACK_RPC_URLS: readonly string[] = ["https://ethereum-sepolia-rpc.publicnode.com"];

/** The fallback RPC URLs: none when STREAM_RPC_URL names the server's own RPC. */
export function getStreamFallbackRpcUrls(): readonly string[] {
  return getStreamRpcUrlSetting() === undefined ? DEFAULT_STREAM_FALLBACK_RPC_URLS : [];
}

const streamRpcUrlSchema = z
  .string()
  .url("STREAM_RPC_URL must be a valid URL")
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  }, "STREAM_RPC_URL must use HTTP or HTTPS");

/** The RPC URL for server-side 6529 Stream reads: STREAM_RPC_URL, or the public default. */
export function getStreamRpcUrl(): string {
  const setting = getStreamRpcUrlSetting();
  if (setting === undefined) return DEFAULT_STREAM_RPC_URL;
  const parsed = streamRpcUrlSchema.safeParse(setting);
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "STREAM_RPC_URL is not valid"
    );
  }
  return parsed.data;
}
