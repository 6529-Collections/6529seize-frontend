"use client";

import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import {
  ethereumAddressUrl,
  ethereumTransactionUrl,
} from "@/components/museum/catalogue/explorer";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { QUIET_BUTTON, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type { SafeSigner, SignersReport } from "@/lib/museum/safeSigners";

const locale = DEFAULT_LOCALE;
const FETCH_TIMEOUT_MS = 20_000;

/** The placeholder's rows: one per signer the Safe had when it was drawn. */
const PLACEHOLDER_ROWS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * While the signers are read, the box keeps the ready box's height (9
 * signers, 2 of them named: 660 px below the sm breakpoint, where its last
 * lines wrap, and 591 px from it), so the text after it does not move when
 * the answer arrives. Its last lines sit at the foot, as in the ready box.
 */
const READING_BOX =
  "tw-flex tw-flex-col tw-min-h-[41.25rem] sm:tw-min-h-[37rem]";

const PLACEHOLDER_BAR =
  "tw-block tw-h-5 tw-max-w-full tw-rounded tw-bg-iron-900 motion-safe:tw-animate-pulse";

type ReadState =
  | { readonly kind: "reading" }
  | { readonly kind: "read"; readonly report: SignersReport }
  | { readonly kind: "failed" };

/** "Signers or threshold last changed on 4 December 2026, block 26,560,123", with the transaction. */
function LastChange({
  change,
}: Readonly<{ change: NonNullable<SignersReport["change"]> }>) {
  const date = museumDate(
    new Date(Number(change.timestamp) * 1000).toISOString().slice(0, 10)
  );
  if (date === null) return null;
  return (
    <p className="tw-m-0 tw-mt-2 tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-text-xs tw-leading-5 tw-text-iron-400">
      <span>
        {t(locale, "museum.catalogue.about.page.signers.changed", {
          date,
          block: formatInteger(locale, Number(change.block)),
        })}
      </span>
      <a
        href={ethereumTransactionUrl(change.transactionHash)}
        rel="noreferrer"
        className={TEXT_LINK}
      >
        {t(locale, "museum.catalogue.about.page.signers.changeLink")}
      </a>
    </p>
  );
}

/**
 * The box while the signers are read: its header line says so, and bars
 * stand where the signer rows and the lines after them will be.
 */
function ReadingPlaceholder() {
  return (
    <>
      <p className="tw-m-0 tw-text-sm tw-leading-7 tw-text-iron-400">
        {t(locale, "museum.catalogue.about.page.signers.reading")}
      </p>
      <ul aria-hidden="true" className="tw-m-0 tw-mt-3 tw-list-none tw-p-0">
        {PLACEHOLDER_ROWS.map((row) => (
          <li
            key={row}
            className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-3"
          >
            <span className={`${PLACEHOLDER_BAR} tw-w-[19rem]`} />
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="tw-mt-auto tw-space-y-2 tw-pt-3">
        <span className={`${PLACEHOLDER_BAR} tw-w-[22rem]`} />
        <span className={`${PLACEHOLDER_BAR} tw-w-[26rem]`} />
      </div>
    </>
  );
}

/** An https picture, or an ipfs one through the Museum's gateway. */
function pictureUrl(picture: string): string | null {
  if (picture.startsWith("https://")) return picture;
  const cid = /^ipfs:\/\/(?:ipfs\/)?(.+)$/u.exec(picture)?.[1];
  return cid === undefined ? null : `https://ipfs.6529.io/ipfs/${cid}`;
}

function SignerRow({ signer }: Readonly<{ signer: SafeSigner }>) {
  const { identity } = signer;
  const picture =
    identity?.picture === null || identity?.picture === undefined
      ? null
      : pictureUrl(identity.picture);
  return (
    <li className="tw-flex tw-min-w-0 tw-items-start tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-3">
      {picture === null ? null : (
        // A profile picture the signer's 6529 identity names, from an
        // address the identity gives: next/image allows only listed hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={picture}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="tw-size-10 tw-shrink-0 tw-rounded-full tw-bg-iron-900 tw-object-cover"
        />
      )}
      <div className="tw-min-w-0">
        {identity === null ? null : (
          <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-100">
            <Link
              href={`/${encodeURIComponent(identity.handle)}`}
              prefetch={false}
              className={TEXT_LINK}
            >
              {identity.handle}
            </Link>
            {identity.displayName === null ||
            identity.displayName === identity.handle ? null : (
              <span className="tw-text-iron-400">
                {" "}
                · {identity.displayName}
              </span>
            )}
          </p>
        )}
        {signer.ens === null ? null : (
          <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
            {signer.ens}
          </p>
        )}
        <p className="tw-m-0 tw-break-all tw-font-mono tw-text-xs tw-leading-5 tw-text-iron-400">
          <a
            href={ethereumAddressUrl(signer.address)}
            rel="noreferrer"
            className={TEXT_LINK}
          >
            {signer.address}
          </a>
        </p>
      </div>
    </li>
  );
}

/**
 * The signers of the Safe that holds the Museum's works, and how many must
 * agree, read from Ethereum on the server and fetched here as one cached
 * answer; each signer with its ENS name and, where it has one, its identity
 * on the 6529 chain. The page names the Safe from the Museum's records.
 */
export function AboutSigners({ safe }: Readonly<{ safe: Address }>) {
  const [state, setState] = useState<ReadState>({ kind: "reading" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ kind: "reading" });
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // One answer the server reads and caches; the browser reads nothing
    // from Ethereum or the gateway itself.
    fetch(museumRoutes.aboutSigners, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
      .then(async (response) => {
        const body = (await response.json()) as {
          status?: string;
          report?: SignersReport;
        };
        if (cancelled) return;
        setState(
          response.ok && body.status === "ready" && body.report !== undefined
            ? { kind: "read", report: body.report }
            : { kind: "failed" }
        );
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "failed" });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return (
    <div
      aria-live="polite"
      className={`tw-mt-6 tw-max-w-3xl tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-4 sm:tw-px-6 ${state.kind === "reading" ? READING_BOX : ""}`}
    >
      {state.kind === "reading" ? <ReadingPlaceholder /> : null}
      {state.kind === "failed" ? (
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4">
          <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "museum.catalogue.about.page.signers.failed")}
          </p>
          <button type="button" onClick={retry} className={QUIET_BUTTON}>
            {t(locale, "museum.catalogue.about.page.signers.retry")}
          </button>
        </div>
      ) : null}
      {state.kind === "read" ? (
        <>
          <p className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 tw-text-iron-50">
            {t(locale, "museum.catalogue.about.page.signers.summary", {
              threshold: formatInteger(locale, state.report.threshold),
              owners: formatInteger(locale, state.report.signers.length),
            })}
          </p>
          <ul
            aria-label={t(locale, "museum.catalogue.about.page.signers.list")}
            className="tw-m-0 tw-mt-3 tw-list-none tw-p-0"
          >
            {state.report.signers.map((signer) => (
              <SignerRow key={signer.address} signer={signer} />
            ))}
          </ul>
          <p className="tw-m-0 tw-mt-3 tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-text-xs tw-leading-5 tw-text-iron-400">
            <span>
              {t(locale, "museum.catalogue.about.page.signers.block", {
                block: formatInteger(locale, Number(state.report.block)),
              })}
            </span>
            <a
              href={ethereumAddressUrl(safe)}
              rel="noreferrer"
              className={TEXT_LINK}
            >
              {t(locale, "museum.catalogue.about.page.signers.safe")}
            </a>
          </p>
          {state.report.change === null ? null : (
            <LastChange change={state.report.change} />
          )}
          {state.report.identitiesRead ? null : (
            <p className="tw-m-0 tw-mt-2 tw-text-xs tw-leading-5 tw-text-iron-400">
              {t(locale, "museum.catalogue.about.page.signers.noIdentities")}
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}
