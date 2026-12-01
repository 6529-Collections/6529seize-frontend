import Link from "next/link";
import type { ReactNode } from "react";
import { compareLocalized, formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import type {
  Catalogue,
  CatalogueAcquisition,
} from "@/lib/museum/catalogue/types";
import { shortenValue } from "@/components/museum/catalogue/explorer";
import { HomeVerify } from "./HomeVerify";
import {
  ETHERSCAN_SEPOLIA,
  locale,
  SECTION_HEADING,
  SMALL_CAPS,
  TEXT_LINK,
} from "./homeFormat";

const compare = (left: string, right: string) =>
  compareLocalized(locale, left, right);

/** Acquisitions by accession number, lowest first; unnumbered ones last. */
function byAccession(
  left: CatalogueAcquisition,
  right: CatalogueAcquisition
): number {
  if (left.accessionNumber === right.accessionNumber) return 0;
  if (left.accessionNumber === null) return 1;
  if (right.accessionNumber === null) return -1;
  return compare(left.accessionNumber, right.accessionNumber);
}

const DEED_OF_GIFT = /deed of gift/iu;

/**
 * Where the home page sends a reader to check a signature: the first
 * acquisition, by accession number, that carries a deed of gift, else the
 * first that carries any signed statement. Null when the records hold none.
 */
function signedStatementLink(
  statements: Catalogue["statements"],
  acquisitions: Catalogue["acquisitions"]
): { readonly href: string; readonly deed: boolean } | null {
  if (statements.length === 0) return null;
  const signed = acquisitions
    .filter((acquisition) => acquisition.statements.length > 0)
    .sort(byAccession);
  const deed = signed.find((acquisition) =>
    acquisition.statements.some((statement) =>
      DEED_OF_GIFT.test(statement.title)
    )
  );
  const target = deed ?? signed[0];
  if (target === undefined) return null;
  return { href: `${target.href}#statements`, deed: deed !== undefined };
}

function SignedStatementLine({
  statements,
  acquisitions,
}: {
  readonly statements: Catalogue["statements"];
  readonly acquisitions: Catalogue["acquisitions"];
}) {
  const target = signedStatementLink(statements, acquisitions);
  if (target === null) return null;
  const link = (
    <Link key="link" href={target.href} className={TEXT_LINK}>
      {t(locale, "museum.catalogue.home.checkSignature")}
    </Link>
  );
  return (
    <p className="tw-m-0 tw-mt-8 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
      {tRich<ReactNode>(
        locale,
        target.deed
          ? "museum.catalogue.home.deed"
          : "museum.catalogue.home.signedStatement",
        { link }
      )}
    </p>
  );
}

export function HomeProvenance({
  source,
  statements = [],
  acquisitions = [],
}: {
  readonly source: Catalogue["source"];
  readonly statements?: Catalogue["statements"];
  readonly acquisitions?: Catalogue["acquisitions"];
}) {
  const records = formatInteger(locale, source.verified);
  const block =
    source.blockNumber === null ? null : (
      <a
        key="block"
        href={`${ETHERSCAN_SEPOLIA}/block/${source.blockNumber}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`${TEXT_LINK} tw-tabular-nums`}
      >
        {t(locale, "museum.catalogue.home.block", {
          number: formatInteger(locale, source.blockNumber),
        })}
      </a>
    );
  const computed: ReactNode =
    block === null
      ? t(locale, "museum.catalogue.home.computedNoBlock", { records })
      : tRich<ReactNode>(locale, "museum.catalogue.home.computed", {
          records,
          block,
        });
  return (
    <section
      aria-labelledby="museum-home-provenance"
      className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-5 tw-py-8 sm:tw-px-8 sm:tw-py-10 lg:tw-px-12"
    >
      <h2 id="museum-home-provenance" className={SECTION_HEADING}>
        {t(locale, "museum.catalogue.home.provenanceHeading")}
      </h2>
      <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {t(locale, "museum.catalogue.home.provenanceLead")}
      </p>
      <p className="tw-m-0 tw-mt-8 tw-max-w-4xl tw-text-2xl tw-font-semibold tw-leading-snug tw-tracking-[-0.01em] tw-text-iron-50 sm:tw-text-3xl">
        {computed}
      </p>
      {source.registryAddress === null ? null : (
        <dl className="tw-m-0 tw-mt-4 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1">
          <dt className={SMALL_CAPS}>
            {t(locale, "museum.catalogue.home.registry")}
          </dt>
          <dd className="tw-m-0 tw-min-w-0">
            <a
              href={`${ETHERSCAN_SEPOLIA}/address/${source.registryAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              title={source.registryAddress}
              className={`${TEXT_LINK} tw-break-all tw-font-mono tw-text-sm`}
            >
              {/* On a phone the address is shortened rather than broken. */}
              <span className="sm:tw-hidden">
                {shortenValue(source.registryAddress, 10, 8)}
              </span>
              <span className="tw-hidden sm:tw-inline">
                {source.registryAddress}
              </span>
            </a>
          </dd>
        </dl>
      )}
      <div className="tw-mt-8 tw-max-w-3xl">
        <p className="tw-m-0 tw-mb-4 tw-text-base tw-leading-7 tw-text-iron-300">
          {t(locale, "museum.catalogue.home.verifyExplain")}
        </p>
        <HomeVerify />
      </div>
      <SignedStatementLine
        statements={statements}
        acquisitions={acquisitions}
      />
      <dl
        aria-label={t(locale, "museum.catalogue.home.statusLabel")}
        className="tw-m-0 tw-mt-10 tw-grid tw-gap-6 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6 md:tw-grid-cols-2"
      >
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-[0.16em] tw-text-primary-300">
            {t(locale, "museum.catalogue.home.today")}
          </dt>
          <dd className="tw-m-0 tw-mt-2 tw-text-base tw-leading-7 tw-text-iron-200">
            {t(locale, "museum.catalogue.home.todayText")}
          </dd>
        </div>
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-[0.16em] tw-text-iron-400">
            {t(locale, "museum.catalogue.home.next")}
          </dt>
          <dd className="tw-m-0 tw-mt-2 tw-text-base tw-leading-7 tw-text-iron-300">
            {t(locale, "museum.catalogue.home.nextText")}
          </dd>
        </div>
      </dl>
    </section>
  );
}
