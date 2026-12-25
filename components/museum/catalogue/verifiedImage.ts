"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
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
/**
 * A larger file, such as an animation of several megabytes, gets one
 * millisecond per hundred bytes: 45 seconds for 4.5 MB.
 */
const BYTES_PER_MS = 100;

/** The type a still's bytes are served as, unless the caller names another. */
const STILL_TYPE = "image/webp";

/**
 * `unavailable`: no gateway returned the bytes. `mismatch`: bytes came back
 * but none matched the record's size and digest, so they are not shown.
 */
export type VerifiedImageState =
  | { readonly kind: "pending" }
  | { readonly kind: "verified"; readonly url: string; readonly width: number }
  | { readonly kind: "unavailable" }
  | { readonly kind: "mismatch" };

type CheckResult =
  | { readonly kind: "verified"; readonly blob: Blob }
  | { readonly kind: "unavailable" }
  | { readonly kind: "mismatch" };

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

/** A gateway's error page sent with a 200 is not the file, so it is no mismatch. */
function isTextResponse(response: Response): boolean {
  const type = response.headers.get("content-type") ?? "";
  return /^(?:text\/|application\/json)/iu.test(type);
}

function fetchTimeout(byteSize: number): number {
  return Math.max(FETCH_TIMEOUT_MS, Math.ceil(byteSize / BYTES_PER_MS));
}

async function fetchVerified(
  derivative: OnchainImageDerivative,
  mediaType: string
): Promise<CheckResult> {
  const urls = getDecentralizedMediaFetchUrls(`ipfs://${derivative.cid}`, {
    resolverEndpoint: publicEnv.MEDIA_RESOLVER_ENDPOINT,
    includeExternalFallbacks: true,
  });
  let mismatched = false;
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(fetchTimeout(derivative.byteSize)),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok || isTextResponse(response)) continue;
      const buffer = await response.arrayBuffer();
      const digest =
        buffer.byteLength === derivative.byteSize
          ? toHex(await crypto.subtle.digest("SHA-256", buffer))
          : null;
      if (digest === derivative.sha256.replace(/^0x/u, "").toLowerCase()) {
        return {
          kind: "verified",
          blob: new Blob([buffer], { type: mediaType }),
        };
      }
      mismatched = true;
    } catch {
      // A gateway that times out or refuses is skipped; the next is asked.
    }
  }
  return { kind: mismatched ? "mismatch" : "unavailable" };
}

/*
 * One check per CID per page: a card, the hero and the full-screen view of
 * the same derivative share it. A failed check is forgotten so a later view
 * (or Try again) asks the gateways again.
 */
const checks = new Map<string, Promise<CheckResult>>();
/** The most checks kept at once; the oldest is dropped when a new one starts. */
const MAX_CHECKS = 64;

function verifiedBlob(
  derivative: OnchainImageDerivative,
  mediaType: string
): Promise<CheckResult> {
  const known = checks.get(derivative.cid);
  if (known !== undefined) return known;
  if (checks.size >= MAX_CHECKS) {
    const oldest = checks.keys().next().value;
    if (oldest !== undefined) checks.delete(oldest);
  }
  const check = fetchVerified(derivative, mediaType).then((result) => {
    if (result.kind !== "verified") checks.delete(derivative.cid);
    return result;
  });
  checks.set(derivative.cid, check);
  return check;
}

/** Drops a settled check, so its bytes can be freed once no view shows them. */
function releaseCheck(cid: string, check: Promise<CheckResult>): void {
  if (checks.get(cid) === check) checks.delete(cid);
}

/**
 * The verified image for a frame: waits until the frame is near the
 * viewport (unless `eager`), picks the smallest derivative that covers its
 * rendered width (or `minWidth`, when larger), and returns an object URL
 * only after the bytes pass the check. `retry` asks the gateways again.
 * With `release`, the check is dropped when the frame goes, for a view
 * that passes through many images (the home page's slideshow); a later
 * view of the same image asks the gateways again. `mediaType` is the type
 * the verified bytes are served as (a still is WebP).
 */
export function useVerifiedImage(
  derivatives: readonly OnchainImageDerivative[],
  frame: RefObject<HTMLElement | null>,
  options: {
    readonly eager?: boolean;
    readonly minWidth?: number;
    readonly release?: boolean;
    readonly mediaType?: string;
  } = {}
): { readonly state: VerifiedImageState; readonly retry: () => void } {
  const {
    eager = false,
    minWidth = 0,
    release = false,
    mediaType = STILL_TYPE,
  } = options;
  const [state, setState] = useState<VerifiedImageState>({ kind: "pending" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ kind: "pending" });
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const element = frame.current;
    if (element === null) return undefined;
    let cancelled = false;
    let objectUrl: string | null = null;
    let started: { cid: string; check: Promise<CheckResult> } | null = null;
    const start = () => {
      const width = Math.max(element.clientWidth || 640, minWidth);
      const derivative = pickDerivative(
        derivatives,
        width,
        window.devicePixelRatio || 1
      );
      if (derivative === undefined) {
        setState({ kind: "unavailable" });
        return;
      }
      const check = verifiedBlob(derivative, mediaType);
      started = { cid: derivative.cid, check };
      check
        .then((result) => {
          if (cancelled) return;
          if (result.kind !== "verified") {
            setState({ kind: result.kind });
            return;
          }
          objectUrl = URL.createObjectURL(result.blob);
          setState({
            kind: "verified",
            url: objectUrl,
            width: derivative.width,
          });
        })
        .catch(() => {
          if (!cancelled) setState({ kind: "unavailable" });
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
      if (release && started !== null) {
        releaseCheck(started.cid, started.check);
      }
    };
  }, [derivatives, eager, frame, minWidth, release, mediaType, attempt]);

  return { state, retry };
}
