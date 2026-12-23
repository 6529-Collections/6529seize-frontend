"use client";
import { formatWorkCaption, type ArtworkCaption } from "./workCaption";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useRef, useState } from "react";
import { publicEnv } from "@/config/env";
import "@/i18n/namespaces/museum-catalogue";
import { t } from "@/i18n/messages";
import { getDecentralizedMediaFetchUrls } from "@/lib/media/decentralized-media";
import {
  gatewayPageUrl,
  retainedHtmlDocument,
  type IpfsTarget,
} from "@/lib/museum/catalogue/retainedHtml";
import { cidFromText, sha256FromRawCid } from "@/lib/museum/onchain/cid";
import { QUIET_BUTTON, TEXT_LINK } from "./styles";

const FETCH_TIMEOUT_MS = 20_000;
/** An entry document larger than this is not a book page; it is not read. */
const MAX_DOCUMENT_BYTES = 5_000_000;

type RetainedState =
  | { readonly kind: "pending" }
  | {
      readonly kind: "ready";
      readonly srcDoc: string;
      readonly pageUrl: string;
    }
  | { readonly kind: "unavailable" }
  | { readonly kind: "mismatch" };

type Fetched =
  | {
      readonly kind: "ready";
      readonly srcDoc: string;
      readonly pageUrl: string;
    }
  | { readonly kind: "unavailable" }
  | { readonly kind: "mismatch" };

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

/** The SHA-256 a raw CID names, when the entry document is the CID itself. */
function expectedDigest(target: IpfsTarget): string | null {
  if (target.path !== "") return null;
  const cid = cidFromText(target.cid);
  const digest = cid === null ? null : sha256FromRawCid(cid);
  return digest === null ? null : digest.slice(2).toLowerCase();
}

/** The `https://host/ipfs/` base of a path-gateway address, or null. */
function pathGatewayBase(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.pathname.startsWith("/ipfs/")
      ? `${parsed.origin}/ipfs/`
      : null;
  } catch {
    return null;
  }
}

/**
 * Reads the entry document by CID from the Museum's gateway list (its
 * resolver, then the public path gateways), and points the document's files
 * at the gateway that answered, by CID, so every file the book loads comes
 * from the same retained copies.
 *
 * The entry document is hash-checked only when its address is a raw CID
 * (raw codec, SHA-256, no path below it): that CID is the digest of the
 * bytes. A file inside a folder CID, or a dag-pb file, is named by a DAG a
 * browser cannot check without fetching and decoding its blocks, so it is
 * read from the gateway unchecked.
 */
async function fetchRetained(target: IpfsTarget): Promise<Fetched> {
  const address =
    target.path === "" ? target.cid : `${target.cid}/${target.path}`;
  const urls = getDecentralizedMediaFetchUrls(`ipfs://${address}`, {
    resolverEndpoint: publicEnv.MEDIA_RESOLVER_ENDPOINT,
    includeExternalFallbacks: true,
  });
  const digest = expectedDigest(target);
  let mismatched = false;
  for (const url of urls) {
    const gatewayBase = pathGatewayBase(url);
    if (gatewayBase === null) continue;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) continue;
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > MAX_DOCUMENT_BYTES) continue;
      if (
        digest !== null &&
        toHex(await crypto.subtle.digest("SHA-256", buffer)) !== digest
      ) {
        mismatched = true;
        continue;
      }
      const html = new TextDecoder().decode(buffer);
      return {
        kind: "ready",
        srcDoc: retainedHtmlDocument(html, gatewayBase, target),
        pageUrl: gatewayPageUrl(gatewayBase, target),
      };
    } catch {
      // A gateway that times out or refuses is skipped; the next is asked.
    }
  }
  return { kind: mismatched ? "mismatch" : "unavailable" };
}

/**
 * An HTML work, such as a book, whose recorded address is a Pinata gateway
 * that no longer serves it. The entry document comes from the Museum's
 * working IPFS gateway, its Pinata and relative links point there, and it
 * renders in a sandboxed `srcdoc` frame (no same-origin access). The frame
 * inherits this page's CSP, so the book's own scripts may not run; its text,
 * images and videos do. Full screen sits under its left edge, with a link to
 * the book on that gateway.
 */
export function RetainedHtmlWork({
  cid,
  path,
  caption: sourceCaption,
  aspectRatio = null,
}: Readonly<{
  /** The work's CID on IPFS, from its recorded Pinata address. */
  cid: string;
  /** The entry document's path below the CID; "" for none. */
  path: string;
  /** "Artist, Title, date", for the frame's accessible name. */
  caption: ArtworkCaption;
  aspectRatio?: number | null;
}>) {
  const locale = useBrowserLocale();
  const caption = formatWorkCaption(sourceCaption, locale);

  const frame = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RetainedState>({ kind: "pending" });
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const ratio = aspectRatio !== null && aspectRatio > 0 ? aspectRatio : 1;

  useEffect(() => {
    let cancelled = false;
    fetchRetained({ cid, path })
      .then((result) => {
        if (!cancelled) setState(result);
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "unavailable" });
      });
    return () => {
      cancelled = true;
    };
  }, [cid, path, attempt]);

  const retry = useCallback(() => {
    setState({ kind: "pending" });
    setAttempt((value) => value + 1);
  }, []);

  const fullScreen = () => {
    const element = frame.current;
    if (element === null || typeof element.requestFullscreen !== "function") {
      setFailed(true);
      return;
    }
    element.requestFullscreen().catch(() => setFailed(true));
  };

  return (
    <figure
      className="tw-m-0 tw-mx-auto tw-w-full"
      style={{ maxWidth: `min(100%, calc(80svh * ${ratio}))` }}
    >
      <div
        ref={frame}
        className="tw-relative tw-w-full tw-overflow-hidden tw-bg-black"
        style={{ aspectRatio: ratio }}
      >
        {state.kind === "ready" ? (
          <iframe
            srcDoc={state.srcDoc}
            title={t(locale, "museum.catalogue.work.viewer.htmlTitle", {
              caption,
            })}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            allow="fullscreen"
            className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
          />
        ) : null}
        {state.kind === "unavailable" || state.kind === "mismatch" ? (
          <div className="tw-absolute tw-inset-0 tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-4 tw-p-6 tw-text-center tw-text-sm tw-leading-6 tw-text-iron-300">
            <p className="tw-m-0 tw-max-w-xs tw-break-words">
              {state.kind === "unavailable"
                ? t(locale, "museum.catalogue.work.viewer.bookUnavailable")
                : t(locale, "museum.catalogue.work.viewer.bookMismatch")}
            </p>
            {state.kind === "unavailable" ? (
              <button type="button" onClick={retry} className={QUIET_BUTTON}>
                {t(locale, "museum.catalogue.work.viewer.retry")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <figcaption className="tw-mt-3 tw-flex tw-flex-col tw-gap-3 tw-text-sm tw-leading-6">
        <span className="tw-flex tw-min-h-11 tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2">
          {state.kind === "ready" ? (
            <>
              <button
                type="button"
                onClick={fullScreen}
                className={QUIET_BUTTON}
              >
                <ArrowsPointingOutIcon
                  aria-hidden="true"
                  className="tw-size-4"
                />
                {t(locale, "museum.catalogue.shell.live.fullScreen")}
              </button>
              <a
                href={state.pageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={TEXT_LINK}
              >
                {t(locale, "museum.catalogue.work.viewer.htmlPage")}
                <span className="tw-sr-only">
                  {` ${t(locale, "museum.catalogue.shell.newTab")}`}
                </span>
              </a>
            </>
          ) : null}
          {failed ? (
            <span role="status" className="tw-text-iron-400">
              {t(locale, "museum.catalogue.shell.live.fullScreenUnavailable")}
            </span>
          ) : null}
        </span>
        <span className="tw-text-iron-400">
          {t(locale, "museum.catalogue.work.viewer.retainedNote")}
        </span>
      </figcaption>
    </figure>
  );
}
