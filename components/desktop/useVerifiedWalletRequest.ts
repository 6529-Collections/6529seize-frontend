"use client";

import { useEffect, useMemo, useState } from "react";
import { useConfig } from "wagmi";
import {
  type ParsedWalletRequestFragment,
  verifyWalletRequestFragment,
} from "@/lib/desktop/wallet-forwarding";
import {
  describeWalletRequest,
  type WalletRequestDescription,
  type WalletRequestRefusal,
} from "@/lib/desktop/walletRequestDescribe";

/** Where the local 6529 Desktop server reports this run's request signer. */
const WALLET_REQUEST_SIGNER_PATH = "/browser-connector/signer";

export type Verified =
  | { readonly kind: "checking" }
  | { readonly kind: "invalid"; readonly expired: boolean }
  | {
      readonly kind: "refused";
      readonly fragment: ParsedWalletRequestFragment;
      readonly refusal: WalletRequestRefusal;
    }
  | {
      readonly kind: "ready";
      readonly fragment: ParsedWalletRequestFragment;
      readonly description: WalletRequestDescription;
    };

async function fetchRequestSigner(): Promise<string | null> {
  try {
    const response = await fetch(WALLET_REQUEST_SIGNER_PATH, {
      cache: "no-store",
      credentials: "omit",
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const signer =
      typeof body === "object" && body !== null
        ? (body as { signer?: unknown }).signer
        : undefined;
    return typeof signer === "string" ? signer : null;
  } catch {
    return null;
  }
}

/**
 * Verify the request in this page's fragment: shape, the 6529 Desktop
 * signature, then origin, lifetime, and whether it can be described. A
 * request 6529 Desktop did not sign is invalid whatever its times say.
 * Nothing is shown to sign unless every check passes.
 */
async function verifyFragment(
  hash: string,
  origin: string,
  allowedChainIds: readonly number[]
): Promise<Verified> {
  const signer = await fetchRequestSigner();
  const parsed = await verifyWalletRequestFragment(hash, {
    origin,
    now: Date.now(),
    allowedChainIds,
    signer,
  });
  if (!parsed.ok) {
    return { kind: "invalid", expired: parsed.problem === "expired" };
  }
  const described = describeWalletRequest(parsed.value.request, origin);
  return described.ok
    ? { kind: "ready", fragment: parsed.value, description: described.value }
    : { kind: "refused", fragment: parsed.value, refusal: described.refusal };
}

/** The verified request in this page's fragment, checked once per hash. */
export function useVerifiedRequest(hash: string): Verified {
  const { chains } = useConfig();
  const chainIds = useMemo(() => chains.map((chain) => chain.id), [chains]);
  const [verified, setVerified] = useState<Verified>({ kind: "checking" });
  useEffect(() => {
    let active = true;
    verifyFragment(hash, globalThis.location.origin, chainIds)
      .then((result) => {
        if (active) setVerified(result);
      })
      .catch(() => {
        if (active) setVerified({ kind: "invalid", expired: false });
      });
    return () => {
      active = false;
    };
  }, [hash, chainIds]);
  return verified;
}

/** Turns the request to an expired one when its time runs out. */
export function useExpired(expiresAt: number | null): boolean {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (expiresAt === null) return undefined;
    // An expired request never parses, so this only waits out the rest.
    const remaining = Math.max(0, expiresAt - Date.now());
    const timer = setTimeout(() => setExpired(true), remaining);
    return () => clearTimeout(timer);
  }, [expiresAt]);
  return expired;
}
