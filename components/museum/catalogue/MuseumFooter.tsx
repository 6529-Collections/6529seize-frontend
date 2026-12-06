import Link from "next/link";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueSource } from "@/lib/museum/catalogue/types";
import { sepoliaAddressUrl } from "./explorer";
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

/** The colophon: what the pages were computed from, and that it is a test registry. */
export function MuseumFooter({
  source,
}: Readonly<{ source: CatalogueSource | null }>) {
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
            <p className="tw-m-0">
              {t(
                locale,
                source.source === "fixture"
                  ? "museum.catalogue.shell.footer.fixture"
                  : "museum.catalogue.shell.footer.testnet"
              )}
            </p>
            <p className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-1">
              {source.registryAddress === null ? null : (
                <a
                  href={sepoliaAddressUrl(source.registryAddress)}
                  rel="noreferrer"
                  className={TEXT_LINK}
                >
                  {t(locale, "museum.catalogue.shell.footer.registryLink")}
                </a>
              )}
              <Link href="/provenance" prefetch={false} className={TEXT_LINK}>
                {t(locale, "museum.catalogue.shell.footer.provenanceLink")}
              </Link>
            </p>
          </>
        )}
      </div>
    </footer>
  );
}
