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
import type {
  SafeSigner,
  SafeSigners,
  SignerChange,
} from "@/lib/museum/safeSigners";

const locale = DEFAULT_LOCALE;
const RPC_TIMEOUT_MS = 15_000;

type ReadState =
  | { readonly kind: "reading" }
  | {
      readonly kind: "read";
      readonly result: SafeSigners;
      /** The last change of signers or threshold, once found; null when none was. */
      readonly change: SignerChange | null;
    }
  | { readonly kind: "failed" };

/** "Signers last changed on 4 December 2026, block 26,560,123", with the transaction. */
function LastChange({ change }: Readonly<{ change: SignerChange }>) {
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
 * agree, read from Ethereum in the visitor's browser at the latest block;
 * each signer with its ENS name and, where it has one, its identity on the
 * 6529 chain. The page names the Safe from the Museum's records.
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
    // The reader and viem load only now, after the page has loaded, so the
    // page's first load carries none of them.
    const read = async () => {
      const reader = await import("@/lib/museum/safeSigners");
      const client = reader.mainnetClient(RPC_TIMEOUT_MS);
      const result = await reader.readSafeSigners(client, safe);
      if (cancelled) return;
      setState({ kind: "read", result, change: null });
      // The history is read after the list shows; a failure leaves the
      // line out rather than showing a date nobody checked.
      reader
        .readLastSignerChange(client, safe, result.block)
        .then((change) => {
          if (!cancelled && change !== null)
            setState({ kind: "read", result, change });
        })
        .catch(() => undefined);
    };
    read().catch(() => {
      if (!cancelled) setState({ kind: "failed" });
    });
    return () => {
      cancelled = true;
    };
  }, [safe, attempt]);

  return (
    <div
      aria-live="polite"
      className="tw-mt-6 tw-max-w-3xl tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-4 sm:tw-px-6"
    >
      {state.kind === "reading" ? (
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "museum.catalogue.about.page.signers.reading")}
        </p>
      ) : null}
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
              threshold: formatInteger(locale, state.result.threshold),
              owners: formatInteger(locale, state.result.signers.length),
            })}
          </p>
          <ul
            aria-label={t(locale, "museum.catalogue.about.page.signers.list")}
            className="tw-m-0 tw-mt-3 tw-list-none tw-p-0"
          >
            {state.result.signers.map((signer) => (
              <SignerRow key={signer.address} signer={signer} />
            ))}
          </ul>
          <p className="tw-m-0 tw-mt-3 tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-text-xs tw-leading-5 tw-text-iron-400">
            <span>
              {t(locale, "museum.catalogue.about.page.signers.block", {
                block: formatInteger(locale, Number(state.result.block)),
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
          {state.change === null ? null : <LastChange change={state.change} />}
          {state.result.identitiesRead ? null : (
            <p className="tw-m-0 tw-mt-2 tw-text-xs tw-leading-5 tw-text-iron-400">
              {t(locale, "museum.catalogue.about.page.signers.noIdentities")}
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}
