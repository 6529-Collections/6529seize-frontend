import { MuseumLabel } from "@/components/museum/catalogue/MuseumLanguage";
import {
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAddress } from "viem";
import { compareLocalized } from "@/i18n/format";
import { DEED_OF_GIFT_INSTRUMENT } from "@/lib/museum/catalogue/statements";
import type {
  Catalogue,
  CatalogueAcquisition,
} from "@/lib/museum/catalogue/types";
import {
  registryAddressUrl,
  registryBlockUrl,
  shortenValue,
} from "@/components/museum/catalogue/explorer";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";
import { HomeVerify } from "./HomeVerify";
import { locale, SECTION_HEADING, SMALL_CAPS, TEXT_LINK } from "./homeFormat";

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

/**
 * Where the home page sends a reader to check a signature: the first
 * acquisition, by accession number, that carries a deed of gift, else the
 * first that carries any signed statement. Null when the records hold none.
 * With a deed, `deedSigner` is the address its record says signed it.
 * @api
 */
export function signedStatementLink(
  statements: Catalogue["statements"],
  acquisitions: Catalogue["acquisitions"]
): { readonly href: string; readonly deedSigner: string | null } | null {
  if (statements.length === 0) return null;
  const signed = acquisitions
    .filter((acquisition) => acquisition.statements.length > 0)
    .sort(byAccession);
  for (const acquisition of signed) {
    // By the instrument its record states: a title can name a gift without
    // the statement being the deed, as a donor's statement of gift does.
    const deed = acquisition.statements.find(
      (statement) => statement.instrument === DEED_OF_GIFT_INSTRUMENT
    );
    if (deed !== undefined) {
      return {
        href: `${acquisition.href}#statements`,
        // Lower case first: a record's mixed case is not always a checksum.
        deedSigner: getAddress(deed.signer.toLowerCase()),
      };
    }
  }
  const [target] = signed;
  if (target === undefined) return null;
  return { href: `${target.href}#statements`, deedSigner: null };
}

/**
 * The line that sends a reader to check a signature. For a deed of gift it
 * names the address that signed it, which the signature check confirms. The
 * catalogue does not tie that address to the account that held the works,
 * so the line does not say the two are the same.
 */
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
      {museumText("museum.catalogue.home.checkSignature")}
    </Link>
  );
  const address =
    target.deedSigner === null ? null : (
      <span
        key="address"
        title={target.deedSigner}
        className="tw-font-mono tw-text-[0.9em]"
      >
        {shortenValue(target.deedSigner)}
      </span>
    );
  return (
    <p className="tw-m-0 tw-mt-8 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
      {address === null
        ? museumText("museum.catalogue.home.signedStatement", {
            link,
          })
        : museumText("museum.catalogue.shell.statement.deedSignedBy", {
            address,
            link,
          })}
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
  const records = museumInteger(source.verified);
  const block =
    source.blockNumber === null ? null : (
      <a
        key="block"
        href={registryBlockUrl(source.blockNumber)}
        target="_blank"
        rel="noopener noreferrer"
        className={`${TEXT_LINK} tw-tabular-nums`}
      >
        {museumText("museum.catalogue.home.block", {
          number: museumInteger(source.blockNumber),
        })}
      </a>
    );
  const computed: ReactNode =
    block === null
      ? museumText("museum.catalogue.home.computedNoBlock", { records })
      : museumText("museum.catalogue.home.computed", {
          records,
          block,
        });
  return (
    <section
      aria-labelledby="museum-home-provenance"
      className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-5 tw-py-8 sm:tw-px-8 sm:tw-py-10 lg:tw-px-12"
    >
      <h2 id="museum-home-provenance" className={SECTION_HEADING}>
        {museumText("museum.catalogue.home.provenanceHeading")}
      </h2>
      <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {museumText("museum.catalogue.home.provenanceLead", {
          network: ONCHAIN_MUSEUM_NETWORK.testnet
            ? museumText("museum.catalogue.home.testNetworkName", {
                network: ONCHAIN_MUSEUM_NETWORK.name,
              })
            : ONCHAIN_MUSEUM_NETWORK.name,
        })}
      </p>
      <p className="tw-m-0 tw-mt-8 tw-max-w-4xl tw-text-2xl tw-font-semibold tw-leading-snug tw-tracking-[-0.01em] tw-text-iron-50 sm:tw-text-3xl">
        {computed}
      </p>
      {source.registryAddress === null ? null : (
        <dl className="tw-m-0 tw-mt-4 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1">
          <dt className={SMALL_CAPS}>
            {museumText("museum.catalogue.home.registry")}
          </dt>
          <dd className="tw-m-0 tw-min-w-0">
            <a
              href={registryAddressUrl(source.registryAddress)}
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
          {museumText("museum.catalogue.home.verifyExplain")}
        </p>
        <HomeVerify />
      </div>
      <SignedStatementLine
        statements={statements}
        acquisitions={acquisitions}
      />
      {/* The move to mainnet is the status only while the registry is on a test network. */}
      {ONCHAIN_MUSEUM_NETWORK.testnet ? (
        <MuseumLabel
          as="dl"
          labelKey="museum.catalogue.home.statusLabel"
          className="tw-m-0 tw-mt-10 tw-grid tw-gap-6 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6 md:tw-grid-cols-2"
        >
          <div>
            <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-[0.16em] tw-text-primary-300">
              {museumText("museum.catalogue.home.today")}
            </dt>
            <dd className="tw-m-0 tw-mt-2 tw-text-base tw-leading-7 tw-text-iron-200">
              {museumText("museum.catalogue.home.todayText", {
                network: ONCHAIN_MUSEUM_NETWORK.name,
              })}
            </dd>
          </div>
          <div>
            <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-[0.16em] tw-text-iron-400">
              {museumText("museum.catalogue.home.next")}
            </dt>
            <dd className="tw-m-0 tw-mt-2 tw-text-base tw-leading-7 tw-text-iron-300">
              {museumText("museum.catalogue.home.nextText")}
            </dd>
          </div>
        </MuseumLabel>
      ) : null}
    </section>
  );
}
