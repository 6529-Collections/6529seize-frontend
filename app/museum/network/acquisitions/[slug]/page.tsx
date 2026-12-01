import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Fragment } from "react";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { decisionLinkName } from "@/components/museum/catalogue/decisionName";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { RecordProof } from "@/components/museum/catalogue/RecordProof";
import { SignedStatement } from "@/components/museum/catalogue/SignedStatement";
import { StandardsSection } from "@/components/museum/catalogue/standards/StandardsSection";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { WorkCard } from "@/components/museum/catalogue/WorkCard";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueLink,
  CatalogueRecordLine,
  CatalogueSignedStatement,
  CatalogueSource,
  Funding,
} from "@/lib/museum/catalogue/types";
import {
  CatalogueAnchor,
  CatalogueUnavailable,
  type Fact,
  FactList,
  formatRecordDate,
  LinkList,
  PageHeader,
  Section,
  WorkGrid,
} from "../../artists/_components/CatalogueParts";
import { CatalogueTextBody } from "../../artists/_components/CatalogueTextBody";
import {
  textLinkResolver,
  type TextLinkResolver,
} from "../../_reading/textLinks";
import {
  acquisitionDescription,
  acquisitionJsonLd,
  formatEthFromWei,
  hasFunding,
  orderedSteps,
  PATH_KEYS,
  selectedWorksNote,
  sourceLabel,
  STEP_KEYS,
} from "../_components/acquisitionData";

const locale = DEFAULT_LOCALE;

interface AcquisitionRouteProps {
  readonly params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: AcquisitionRouteProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const state = await getCatalogue();
  const acquisition =
    state.status === "ready" ? state.catalogue.acquisitionBySlug(slug) : null;
  if (acquisition === null) {
    return museumMetadata({
      title: t(locale, "museum.catalogue.acquisitions.title"),
      description: t(locale, "museum.catalogue.acquisitions.description"),
      path: museumRoutes.acquisition(slug),
      // The registry could not be read (or the page is missing): keep the
      // stand-in page out of search indexes, as the work page does.
      robots: { index: false },
    });
  }
  return museumMetadata({
    title: acquisition.title,
    description: acquisitionDescription(locale, acquisition),
    path: acquisition.href,
  });
}

function Links({ links }: Readonly<{ links: readonly CatalogueLink[] }>) {
  return (
    <>
      {links.map((link, index) => (
        <Fragment key={`${link.href}:${link.label}`}>
          {index === 0 ? null : ", "}
          <CatalogueAnchor href={link.href} className={TEXT_LINK}>
            {link.label}
          </CatalogueAnchor>
        </Fragment>
      ))}
    </>
  );
}

function headlineFacts(acquisition: CatalogueAcquisition): Fact[] {
  const facts: Fact[] = [];
  if (acquisition.accessionNumber !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.accessionNumber"),
      value: (
        <span className="tw-tabular-nums">{acquisition.accessionNumber}</span>
      ),
    });
  }
  const selectedNote = selectedWorksNote(locale, acquisition);
  if (acquisition.status !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.status"),
      value: <StatusLabel status={acquisition.status} />,
    });
  } else if (selectedNote !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.status"),
      value: selectedNote,
    });
  }
  if (acquisition.path !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.method"),
      value: t(locale, PATH_KEYS[acquisition.path]),
    });
  }
  if (acquisition.source !== null) {
    facts.push({
      label: sourceLabel(locale, acquisition.path),
      value: <Links links={[acquisition.source]} />,
    });
  }
  if (acquisition.date !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.date"),
      value: (
        <time dateTime={acquisition.date}>
          {formatRecordDate(acquisition.date)}
        </time>
      ),
    });
  }
  if (acquisition.artists.length > 0) {
    facts.push({
      label: t(
        locale,
        acquisition.artists.length === 1
          ? "museum.catalogue.acquisitions.artistsOne"
          : "museum.catalogue.acquisitions.artists"
      ),
      value: <Links links={acquisition.artists} />,
    });
  }
  return facts;
}

function fundingFacts(funding: Funding): Fact[] {
  const facts: Fact[] = [];
  if (funding.contributors !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.contributors"),
      value: formatInteger(locale, funding.contributors),
    });
  }
  const eth = (wei: string | null) => {
    const amount = formatEthFromWei(locale, wei);
    return amount === null
      ? null
      : t(locale, "museum.catalogue.acquisitions.eth", { amount });
  };
  const total = eth(funding.totalWei);
  if (total !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.totalRaised"),
      value: <span className="tw-tabular-nums">{total}</span>,
    });
  }
  const price = eth(funding.priceWei);
  if (price !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.price"),
      value: <span className="tw-tabular-nums">{price}</span>,
    });
  }
  if (funding.funders.length > 0) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.funders"),
      value: <Links links={funding.funders} />,
    });
  }
  if (funding.memeCard !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.memeCard"),
      value: <Links links={[funding.memeCard]} />,
    });
  }
  return facts;
}

function Steps({
  acquisition,
}: Readonly<{ acquisition: CatalogueAcquisition }>) {
  const steps = orderedSteps(acquisition.steps);
  if (steps.length === 0) return null;
  return (
    <Section
      id="steps"
      title={t(locale, "museum.catalogue.acquisitions.steps")}
    >
      <ol className="tw-m-0 tw-max-w-3xl tw-list-none tw-space-y-0 tw-p-0">
        {steps.map((step, index) => (
          <li
            // A step can repeat (two authorizations); its place is its identity.
            key={`${step.step}-${index}`}
            className="tw-grid tw-gap-x-6 tw-gap-y-1 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-4 sm:tw-grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)]"
          >
            <span className="tw-text-base tw-font-semibold tw-text-iron-50">
              {t(locale, STEP_KEYS[step.step])}
            </span>
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-text-sm tw-leading-6 tw-text-iron-200">
              {step.date === null ? null : (
                <time dateTime={step.date}>{formatRecordDate(step.date)}</time>
              )}
              {step.evidence === null ? null : (
                <span className="tw-break-words">
                  <CatalogueAnchor
                    href={step.evidence.href}
                    className={TEXT_LINK}
                  >
                    {step.evidence.label}
                  </CatalogueAnchor>
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const DEED_OF_GIFT = /deed of gift/iu;

/** "Deed of gift" over a single deed; "Signed statements" otherwise. */
function statementsTitle(
  statements: readonly CatalogueSignedStatement[]
): string {
  return statements.length === 1 &&
    statements.every((statement) => DEED_OF_GIFT.test(statement.title))
    ? t(locale, "museum.catalogue.acquisitions.deedOfGift")
    : t(locale, "museum.catalogue.acquisitions.signedStatements");
}

/** Accession numbers of the other acquisitions, to their pages. */
function otherLotHrefs(
  catalogue: Catalogue,
  current: CatalogueAcquisition
): Record<string, string> {
  const hrefs: Record<string, string> = {};
  for (const item of catalogue.acquisitions) {
    if (item.accessionNumber !== null && item.href !== current.href) {
      hrefs[item.accessionNumber] = item.href;
    }
  }
  return hrefs;
}

function Statements({
  acquisition,
  catalogue,
}: Readonly<{ acquisition: CatalogueAcquisition; catalogue: Catalogue }>) {
  const { statements } = acquisition;
  if (statements.length === 0) return null;
  const lotHrefs = otherLotHrefs(catalogue, acquisition);
  return (
    <Section id="statements" title={statementsTitle(statements)}>
      <div className="tw-space-y-12">
        {statements.map((statement) => (
          <SignedStatement
            key={statement.proof.subjectId}
            statement={statement}
            source={catalogue.source}
            headingLevel={3}
            lotHrefs={lotHrefs}
          />
        ))}
      </div>
    </Section>
  );
}

const SUBHEADING =
  "tw-m-0 tw-break-words tw-text-lg tw-font-semibold tw-text-iron-100";

/** A report or dossier kept as a record: closed until the reader opens it. */
function RecordLine({
  line,
  index,
  source,
  resolveLink,
}: Readonly<{
  line: CatalogueRecordLine;
  index: number;
  source: CatalogueSource;
  resolveLink: TextLinkResolver;
}>) {
  const date =
    line.date === null ? null : (
      <time
        dateTime={line.date}
        className="tw-text-sm tw-font-normal tw-text-iron-400"
      >
        {formatRecordDate(line.date)}
      </time>
    );
  if (line.text === null) {
    return (
      <div className="tw-space-y-3">
        <h3 className={SUBHEADING}>{line.label}</h3>
        {date}
        <RecordProof proof={line.proof} source={source} />
      </div>
    );
  }
  return (
    <details className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950">
      <summary className="hover:tw-text-primary-200 tw-flex tw-min-h-11 tw-cursor-pointer tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1 tw-px-4 tw-py-3 tw-text-base tw-font-semibold tw-text-iron-100 focus-visible:tw-rounded-xl focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
        <span className="tw-min-w-0 tw-break-words">{line.label}</span>
        {date}
      </summary>
      <div className="tw-space-y-8 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-px-4 tw-py-6">
        <CatalogueTextBody
          text={line.text}
          anchor={`record-${index}`}
          resolveLink={resolveLink}
        />
        <RecordProof proof={line.proof} source={source} />
      </div>
    </details>
  );
}

export default async function MuseumAcquisitionPage({
  params,
}: AcquisitionRouteProps) {
  await connection();
  const { slug } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <CatalogueUnavailable retryHref={museumRoutes.acquisition(slug)} />;
  }
  const { catalogue } = state;
  const found = catalogue.acquisitionBySlug(slug);
  if (found === null) notFound();
  // Name each decision for what it decided: an acquisition's gift acceptance
  // and its accession would otherwise both read as the acquisition's title.
  const named = (link: CatalogueLink): CatalogueLink => ({
    ...link,
    label: decisionLinkName(catalogue.decisions, link),
  });
  const acquisition = {
    ...found,
    decisions: found.decisions.map(named),
    steps: found.steps.map((step) =>
      step.evidence === null
        ? step
        : { ...step, evidence: named(step.evidence) }
    ),
  };
  const { source } = catalogue;
  const resolveLink = textLinkResolver(catalogue, acquisition.href);
  const facts = headlineFacts(acquisition);

  return (
    <article className="tw-min-w-0">
      <JsonLd data={acquisitionJsonLd(acquisition)} />
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.acquisitions.title"),
            href: museumRoutes.acquisitions,
          },
          { label: acquisition.title, href: acquisition.href },
        ]}
      />
      <PageHeader title={acquisition.title}>
        {facts.length === 0 ? null : (
          <div className="tw-mt-8">
            <FactList facts={facts} />
          </div>
        )}
      </PageHeader>

      {acquisition.works.length === 0 ? null : (
        <Section
          id="works"
          title={t(locale, "museum.catalogue.acquisitions.works")}
        >
          <WorkGrid>
            {acquisition.works.map((work) => (
              <li key={work.id} className="tw-min-w-0">
                <WorkCard work={work} headingLevel={3} />
              </li>
            ))}
          </WorkGrid>
        </Section>
      )}

      <Steps acquisition={acquisition} />

      <Statements acquisition={acquisition} catalogue={catalogue} />

      {hasFunding(acquisition.funding) ? (
        <Section
          id="funding"
          title={t(locale, "museum.catalogue.acquisitions.funding")}
        >
          <FactList facts={fundingFacts(acquisition.funding)} />
        </Section>
      ) : null}

      {acquisition.decisions.length === 0 ? null : (
        <Section
          id="decisions"
          title={t(locale, "museum.catalogue.acquisitions.decisions")}
        >
          <LinkList links={acquisition.decisions} />
        </Section>
      )}

      {acquisition.texts.map((text, index) => (
        <Section
          key={text.proof.subjectId}
          id={`text-${index + 1}`}
          title={text.title}
        >
          <CatalogueTextBody
            text={text}
            anchor={`text-${index + 1}`}
            resolveLink={resolveLink}
          />
        </Section>
      ))}

      <StandardsSection
        framed={false}
        standards={catalogue.standardsFor(
          acquisition.proof.subjectId,
          acquisition.href
        )}
      />

      <Section
        id="record"
        title={t(locale, "museum.catalogue.acquisitions.record")}
      >
        <div className="tw-space-y-8">
          <RecordProof proof={acquisition.proof} source={source} intro />
          {acquisition.records.map((line, index) => (
            <RecordLine
              key={`${line.proof.subjectId}-${index}`}
              line={line}
              index={index + 1}
              source={source}
              resolveLink={resolveLink}
            />
          ))}
          {acquisition.texts.map((text) => (
            <div key={text.proof.subjectId} className="tw-space-y-3">
              <h3 className={SUBHEADING}>{text.title}</h3>
              <RecordProof proof={text.proof} source={source} />
            </div>
          ))}
        </div>
      </Section>
    </article>
  );
}
