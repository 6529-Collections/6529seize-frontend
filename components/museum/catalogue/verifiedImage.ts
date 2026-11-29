"use client";

import { useEffect, useState, type RefObject } from "react";
import { publicEnv } from "@/config/env";
import { getDecentralizedMediaFetchUrls } from "@/lib/media/decentralized-media";
import type { OnchainImageDerivative } from "@/lib/museum/onchain/media";

/*
 * The browser's half of the image check: fetch a derivative by CID from the
 * 6529 resolver or a public gateway, and keep the bytes only when their size
 * and SHA-256 are the ones the chain-verified record gives. The same check
 * as the on-chain preview's VerifiedImage, shared by the Museum's viewer.
 */

const FETCH_TIMEOUT_MS = 20_000;

type VerifiedImageState =
  | { readonly kind: "pending" }
  | { readonly kind: "verified"; readonly url: string; readonly width: number }
  | { readonly kind: "failed" };

/** The smallest derivative at least as wide as the rendered width needs. */
function pickDerivative(
  derivatives: readonly OnchainImageDerivative[],
  cssWidth: number,
  pixelRatio: number
): OnchainImageDerivative | undefined {
  const needed = cssWidth * pixelRatio;
  return (
    derivatives.find((derivative) => derivative.width >= needed) ??
    derivatives.at(-1)
  );
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

async function fetchVerified(
  derivative: OnchainImageDerivative
): Promise<Blob | null> {
  const urls = getDecentralizedMediaFetchUrls(`ipfs://${derivative.cid}`, {
    resolverEndpoint: publicEnv.MEDIA_RESOLVER_ENDPOINT,
    includeExternalFallbacks: true,
  });
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) continue;
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength !== derivative.byteSize) continue;
      const digest = toHex(await crypto.subtle.digest("SHA-256", buffer));
      if (digest === derivative.sha256.toLowerCase()) {
        return new Blob([buffer], { type: "image/webp" });
      }
    } catch {
      // A gateway that times out or refuses is skipped; the next is asked.
    }
  }
  return null;
}

/*
 * One check per CID per page: a card, the hero and the full-screen view of
 * the same derivative share it. A failed check is forgotten so a later view
 * can try again.
 */
const checks = new Map<string, Promise<Blob | null>>();

function verifiedBlob(
  derivative: OnchainImageDerivative
): Promise<Blob | null> {
  const known = checks.get(derivative.cid);
  if (known !== undefined) return known;
  const check = fetchVerified(derivative).then((blob) => {
    if (blob === null) checks.delete(derivative.cid);
    return blob;
  });
  checks.set(derivative.cid, check);
  return check;
}

/**
 * The verified image for a frame: waits until the frame is near the
 * viewport (unless `eager`), picks the smallest derivative that covers its
 * rendered width (or `minWidth`, when larger), and returns an object URL
 * only after the bytes pass the check.
 */
export function useVerifiedImage(
  derivatives: readonly OnchainImageDerivative[],
  frame: RefObject<HTMLElement | null>,
  options: { readonly eager?: boolean; readonly minWidth?: number } = {}
): VerifiedImageState {
  const { eager = false, minWidth = 0 } = options;
  const [state, setState] = useState<VerifiedImageState>({ kind: "pending" });

  useEffect(() => {
    const element = frame.current;
    if (element === null) return undefined;
    let cancelled = false;
    let objectUrl: string | null = null;
    const start = () => {
      const width = Math.max(element.clientWidth || 640, minWidth);
      const derivative = pickDerivative(
        derivatives,
        width,
        window.devicePixelRatio || 1
      );
      if (derivative === undefined) {
        setState({ kind: "failed" });
        return;
      }
      verifiedBlob(derivative)
        .then((blob) => {
          if (cancelled) return;
          if (blob === null) {
            setState({ kind: "failed" });
            return;
          }
          objectUrl = URL.createObjectURL(blob);
          setState({
            kind: "verified",
            url: objectUrl,
            width: derivative.width,
          });
        })
        .catch(() => {
          if (!cancelled) setState({ kind: "failed" });
        });
    };
    let observer: IntersectionObserver | null = null;
    if (eager || typeof IntersectionObserver === "undefined") {
      start();
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            start();
          }
        },
        { rootMargin: "400px" }
      );
      observer.observe(element);
    }
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
  }, [derivatives, eager, frame, minWidth]);

  return state;
}
