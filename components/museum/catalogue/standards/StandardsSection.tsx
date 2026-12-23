import { Fragment } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import { museumSiteOrigin } from "@/lib/museum/catalogue/siteOrigin";
import {
  exportStandards,
  iiifManifestUrl,
} from "@/lib/museum/catalogue/standardsExport";
import type {
  CatalogueStandards,
  CatalogueStandardsRow,
  CatalogueTerm,
} from "@/lib/museum/catalogue/types";
import { TEXT_LINK } from "../styles";
import { StandardDocuments, type StandardItem } from "./StandardDocuments";
import { readableEdtf, standardWords, summaryText } from "./standardsText";

const locale = DEFAULT_LOCALE;

/** A IIIF viewer that opens a manifest given by IIIF Content State (`iiif-content`). */
const IIIF_VIEWER = "https://theseusviewer.org/";

/**
 * The section recedes behind the work's own sections and the Record: a
 * smaller, quieter heading and small subheadings.
 */
const HEADING =
  "tw-m-0 tw-mb-4 tw-scroll-mt-24 tw-break-words tw-text-lg tw-font-semibold tw-tracking-tight tw-text-iron-200";
const SUBHEADING =
  "tw-m-0 tw-mb-2 tw-break-words tw-text-sm tw-font-medium tw-text-iron-400";
/**
 * Use the Record columns when they fit. At large text sizes, place each
 * term below its label before the label can crowd out the value.
 */
const GRID =
  "tw-m-0 tw-grid tw-grid-cols-1 tw-gap-x-6 tw-gap-y-3 tw-text-sm tw-leading-6 @[24rem]/terms:tw-grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)] @[24rem]/terms:tw-gap-y-2";

const AAT_ROWS = new Set<CatalogueStandardsRow["key"]>([
  "objectType",
  "medium",
  "technique",
  "role",
  "classification",
]);

function TermLinks({
  terms,
  aat,
}: Readonly<{ terms: readonly CatalogueTerm[]; aat: boolean }>) {
  return (
    <>
      {terms.map((term, index) => (
        <Fragment key={term.uri}>
          {index === 0 ? null : ", "}
          <a href={term.href} rel="noreferrer" className={TEXT_LINK}>
            {term.label ??
              (aat
                ? t(locale, "museum.catalogue.standards.aatTerm", {
                    id: term.id,
                  })
                : term.id)}
          </a>
        </Fragment>
      ))}
      {aat ? (
        <span className="tw-ml-2 tw-text-xs tw-text-iron-400">
          {t(locale, "museum.catalogue.standards.aat")}
        </span>
      ) : null}
    </>
  );
}

function Authorities({
  standards,
}: Readonly<{ standards: CatalogueStandards }>) {
  const { rows, date } = standards;
  if (rows.length === 0 && date === null) return null;
  const readable = date === null ? null : readableEdtf(date);
  return (
    <div className="tw-min-w-0 tw-@container/terms">
      <h3 className={SUBHEADING}>
        {t(locale, "museum.catalogue.standards.authorities.heading")}
      </h3>
      <dl className={GRID}>
        {rows.map((row) => (
          <div key={row.key} className="tw-min-w-0 @[24rem]/terms:tw-contents">
            <dt className="tw-text-iron-400">
              {t(locale, `museum.catalogue.standards.row.${row.key}`)}
            </dt>
            <dd className="tw-m-0 tw-min-w-0 tw-break-words tw-text-iron-100">
              <TermLinks terms={row.terms} aat={AAT_ROWS.has(row.key)} />
            </dd>
          </div>
        ))}
        {date === null ? null : (
          <div className="tw-min-w-0 @[24rem]/terms:tw-contents">
            <dt className="tw-text-iron-400">
              {t(locale, "museum.catalogue.standards.row.date")}
            </dt>
            <dd className="tw-m-0 tw-min-w-0 tw-break-words tw-text-iron-100">
              {readable ?? date}
              {/* The EDTF form only when it reads differently ("1948~"). */}
              {readable === null || readable === date ? null : (
                <span className="tw-ml-2 tw-font-mono tw-text-xs tw-text-iron-400">
                  {t(locale, "museum.catalogue.standards.edtf", {
                    value: date,
                  })}
                </span>
              )}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

async function standardItems(
  standards: CatalogueStandards,
  origin: string
): Promise<StandardItem[]> {
  // Written once per snapshot's standards, not on every request.
  const documents = await exportStandards(standards.input, origin);
  const manifestUrl = iiifManifestUrl(origin, standards.input.href);
  const items: StandardItem[] = [];
  for (const doc of documents) {
    if (doc === null) continue;
    items.push({
      kind: doc.kind,
      ...standardWords(doc.kind),
      summary: summaryText(doc.summary),
      manifest:
        doc.kind === "iiif"
          ? {
              url: manifestUrl,
              viewer: `${IIIF_VIEWER}?iiif-content=${encodeURIComponent(manifestUrl)}`,
            }
          : null,
    });
  }
  return items;
}

interface StandardsSectionProps {
  readonly standards: CatalogueStandards | null;
  /**
   * True above a framed Record block (a rule and space above, as the block
   * has); false among a page's plain sections.
   */
  readonly framed?: boolean | undefined;
}

/**
 * The section's content, written on the server: each standard's summary
 * comes from the server's own run of its exporter.
 * @api
 */
export async function StandardsSectionBody({
  standards,
  framed = true,
}: Readonly<{ standards: CatalogueStandards; framed?: boolean | undefined }>) {
  const origin = museumSiteOrigin();
  const items = await standardItems(standards, origin);
  if (
    items.length === 0 &&
    standards.rows.length === 0 &&
    standards.date === null
  )
    return null;
  return (
    <section
      aria-labelledby="standards"
      className={
        framed
          ? "tw-mt-14 tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8"
          : "tw-mb-14 tw-min-w-0"
      }
    >
      <h2 id="standards" className={HEADING}>
        {t(locale, "museum.catalogue.standards.heading")}
      </h2>
      <div className="tw-max-w-4xl tw-space-y-6">
        <Authorities standards={standards} />
        {items.length === 0 ? null : (
          <div className="tw-min-w-0">
            <h3 className={SUBHEADING}>
              {t(locale, "museum.catalogue.standards.formats.heading")}
            </h3>
            <StandardDocuments
              items={items}
              input={standards.input}
              origin={origin}
            />
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * "In museum standards": the subject's authorities, Getty AAT terms and EDTF
 * date, then its record in Linked Art, IIIF, LIDO and PREMIS. Sits directly
 * above the page's Record block; renders nothing when the records give
 * nothing to show.
 */
export function StandardsSection({
  standards,
  framed = true,
}: StandardsSectionProps) {
  return standards === null ? null : (
    <StandardsSectionBody standards={standards} framed={framed} />
  );
}
