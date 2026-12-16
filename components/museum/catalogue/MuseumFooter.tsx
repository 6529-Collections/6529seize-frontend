import Link from "next/link";
import type { ReactNode } from "react";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import "@/i18n/namespaces/museum-onchain";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type { CatalogueSource } from "@/lib/museum/catalogue/types";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";
import { registryAddressUrl, registryBlockUrl, shortenValue } from "./explorer";
import { PAGE_COLUMN, TEXT_LINK } from "./styles";

const locale = DEFAULT_LOCALE;

/** "Computed from 589 records on the 6529 Provenance registry at block 9,123,456." */
function colophonText(source: CatalogueSource): string {
  const records = source.verified;
  if (source.blockNumber === null) {
    return t(locale, "museum.catalogue.shell.footer.colophonNoBlock", {
      records: formatInteger(locale, records),
    });
  }
  const block = formatInteger(locale, source.blockNumber);
  if (records === 1) {
    return t(locale, "museum.catalogue.shell.footer.colophonOne", { block });
  }
  return t(locale, "museum.catalogue.shell.footer.colophon", {
    records: formatInteger(locale, records),
    block,
  });
}

/** Where the pages were drawn from: the saved copy, or the test network. */
function sourceText(source: CatalogueSource): string | null {
  if (source.source === "fixture") {
    return t(locale, "museum.catalogue.shell.footer.fixture");
  }
  return ONCHAIN_MUSEUM_NETWORK.testnet
    ? t(locale, "museum.catalogue.shell.footer.testnet", {
        network: ONCHAIN_MUSEUM_NETWORK.name,
      })
    : null;
}

/**
 * The hash of the block the pages were drawn from, shortened, with the full
 * hash as the link's title and accessible name. It links to the block on the
 * explorer, where a reader can compare it.
 */
function BlockHash({
  blockNumber,
  blockHash,
}: Readonly<{ blockNumber: number; blockHash: string }>) {
  const link = (
    <a
      key="hash"
      href={registryBlockUrl(blockNumber)}
      rel="noreferrer"
      title={blockHash}
      className={`${TEXT_LINK} tw-font-mono`}
    >
      {shortenValue(blockHash)}
    </a>
  );
  return (
    <p className="tw-m-0">
      {tRich<ReactNode>(locale, "museum.catalogue.shell.footer.blockHash", {
        hash: link,
      })}
    </p>
  );
}

/** A frozen registry's successor, as its owner named it, with an explorer link. */
function SuccessorNotice({ successor }: Readonly<{ successor: string }>) {
  const link = (
    <a
      key="successor"
      href={registryAddressUrl(successor)}
      rel="noreferrer"
      className={`${TEXT_LINK} tw-break-all tw-font-mono`}
    >
      {successor}
    </a>
  );
  return (
    <p className="tw-m-0 tw-text-iron-300">
      {tRich<ReactNode>(locale, "museum.onchain.registry.successor", {
        address: link,
      })}
    </p>
  );
}

/** A frozen registry: the successor its owner named, or that it is frozen. */
function FreezeNotice({
  freeze,
}: Readonly<{ freeze: { readonly successor: string | null } }>) {
  if (freeze.successor !== null) {
    return <SuccessorNotice successor={freeze.successor} />;
  }
  return (
    <p className="tw-m-0 tw-text-iron-300">
      {t(locale, "museum.catalogue.shell.footer.frozen")}
    </p>
  );
}

/**
 * The colophon: what the pages were computed from, at which block, that it
 * is a test registry, and whether the registry is frozen.
 */
export function MuseumFooter({
  source,
  freeze = null,
}: Readonly<{
  source: CatalogueSource | null;
  freeze?: { readonly successor: string | null } | null;
}>) {
  const origin = source === null ? null : sourceText(source);
  return (
    <footer className="tw-mt-16 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 sm:tw-mt-24">
      <div
        className={`${PAGE_COLUMN} tw-flex tw-flex-col tw-gap-2 tw-py-8 tw-text-sm tw-leading-6 tw-text-iron-400`}
      >
        <p className="tw-m-0 tw-font-medium tw-text-iron-200">
          {t(locale, "museum.catalogue.shell.name")}
        </p>
        {source === null ? null : (
          <>
            <p className="tw-m-0">{colophonText(source)}</p>
            {source.blockNumber === null || source.blockHash === null ? null : (
              <BlockHash
                blockNumber={source.blockNumber}
                blockHash={source.blockHash}
              />
            )}
            {origin === null ? null : <p className="tw-m-0">{origin}</p>}
            <p className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-1">
              {source.registryAddress === null ? null : (
                <a
                  href={registryAddressUrl(source.registryAddress)}
                  rel="noreferrer"
                  className={TEXT_LINK}
                >
                  {t(locale, "museum.catalogue.shell.footer.registryLink", {
                    explorer: ONCHAIN_MUSEUM_NETWORK.explorerName,
                  })}
                </a>
              )}
              <Link href="/provenance" prefetch={false} className={TEXT_LINK}>
                {t(locale, "museum.catalogue.shell.footer.provenanceLink")}
              </Link>
              <Link
                href={museumRoutes.faq}
                prefetch={false}
                className={TEXT_LINK}
              >
                {t(locale, "museum.catalogue.shell.footer.faqLink")}
              </Link>
            </p>
          </>
        )}
        {freeze === null ? null : <FreezeNotice freeze={freeze} />}
      </div>
    </footer>
  );
}
