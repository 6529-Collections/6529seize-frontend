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
import {
  ACQUISITION_STORY_ID,
  museumRoutes,
} from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { DEED_OF_GIFT_INSTRUMENT } from "@/lib/museum/catalogue/statements";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueLink,
  CatalogueRecordLine,
  CatalogueSignedStatement,
  CatalogueSource,
  CatalogueWork,
  Funder,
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
import { RichMessage } from "../../_reading/ReadingParts";
import { recordLineLabel } from "../../works/_lib/workFacts";
import {
  acquisitionDescription,
  acquisitionJsonLd,
  datedStep,
  formatEthExact,
  fundingTotalWei,
  groupedSteps,
  hasFunding,
  PATH_KEYS,
  paymentsOf,
  selectedWorksNote,
  sourceLabel,
  STEP_KEYS,
  stepGroupCount,
  type StepGroup,
  unpaidWorks,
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
  if (acquisition.entry !== null) {
    // The day the Museum received the works, or the decision's day.
    facts.push({
      label: t(
        locale,
        acquisition.entry.kind === "entered"
          ? "museum.catalogue.acquisitions.entered"
          : "museum.catalogue.acquisitions.decided"
      ),
      value: (
        <time dateTime={acquisition.entry.date}>
          {formatRecordDate(acquisition.entry.date)}
        </time>
      ),
    });
  } else if (acquisition.date !== null) {
    // The date is the accession's, else the last step's, and says which.
    const step = datedStep(acquisition.steps);
    facts.push({
      label: t(
        locale,
        step === null ? "museum.catalogue.acquisitions.date" : STEP_KEYS[step]
      ),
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

/** An amount of ether in full, so the funding rows add up as shown. */
function ethExact(wei: string | null): string | null {
  const amount = formatEthExact(locale, wei);
  return amount === null
    ? null
    : t(locale, "museum.catalogue.acquisitions.eth", { amount });
}

/**
 * What was paid for the works: one sale's price; for an open call, what the
 * artists were paid, in how many payments of how much each. In full, as the
 * other funding rows are.
 */
function paidFact(acquisition: CatalogueAcquisition, priceWei: string): Fact {
  const payments = paymentsOf(acquisition.steps);
  const amount = formatEthExact(locale, priceWei);
  const each = formatEthExact(locale, payments.eachWei);
  let value = ethExact(priceWei);
  if (amount !== null && payments.count > 1) {
    value =
      each === null
        ? t(locale, "museum.catalogue.acquisitions.paidInPaymentsMixed", {
            amount,
            count: formatInteger(locale, payments.count),
          })
        : t(locale, "museum.catalogue.acquisitions.paidInPayments", {
            amount,
            count: formatInteger(locale, payments.count),
            each,
          });
  }
  return {
    label: t(
      locale,
      acquisition.path === "openCall"
        ? "museum.catalogue.acquisitions.paidToArtists"
        : "museum.catalogue.acquisitions.price"
    ),
    value: <span className="tw-tabular-nums">{value}</span>,
  };
}

/** The works, each linked to its page, as a list in words. */
function WorkLinks({
  works,
}: Readonly<{ works: readonly { title: string; href: string }[] }>) {
  return (
    <Links
      links={works.map((work) => ({ label: work.title, href: work.href }))}
    />
  );
}

/**
 * Every funder, linked to its page when it has one, else by the name the
 * records give, with what it paid when a transfer records it.
 */
function FunderList({ funders }: Readonly<{ funders: readonly Funder[] }>) {
  return (
    <>
      {funders.map((funder, index) => {
        const name =
          funder.href === null ? (
            funder.label
          ) : (
            <CatalogueAnchor href={funder.href} className={TEXT_LINK}>
              {funder.label}
            </CatalogueAnchor>
          );
        const amount = formatEthExact(locale, funder.amountWei);
        return (
          <Fragment key={`${funder.href ?? ""}:${funder.label}`}>
            {index === 0 ? null : ", "}
            {amount === null ? (
              name
            ) : (
              <RichMessage
                messageKey="museum.catalogue.acquisitions.funderPaid"
                params={{
                  funder: name,
                  amount: <span className="tw-tabular-nums">{amount}</span>,
                }}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
}

function fundingFacts(
  acquisition: CatalogueAcquisition,
  funding: Funding
): Fact[] {
  const facts: Fact[] = [];
  if (funding.contributors !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.contributors"),
      value: formatInteger(locale, funding.contributors),
    });
  }
  // The Meme Card's proceeds paid into the Museum Safe.
  const proceeds = ethExact(funding.totalWei);
  if (proceeds !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.memeCardProceeds"),
      value: <span className="tw-tabular-nums">{proceeds}</span>,
    });
  }
  if (funding.funders.length > 0) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.funders"),
      value: <FunderList funders={funding.funders} />,
    });
  }
  const total = ethExact(fundingTotalWei(funding));
  if (total !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.fundingTotal"),
      value: <span className="tw-tabular-nums">{total}</span>,
    });
  }
  if (funding.priceWei !== null && ethExact(funding.priceWei) !== null) {
    facts.push(paidFact(acquisition, funding.priceWei));
  }
  const unpaid = unpaidWorks(acquisition);
  if (unpaid.length > 0) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.notPaid"),
      value: <WorkLinks works={unpaid} />,
    });
  }
  if (funding.memeCard !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.acquisitions.memeCardVote"),
      value: <Links links={[funding.memeCard]} />,
    });
  }
  return facts;
}

/**
 * The links of a group of steps: each step's record (the selection that
 * authorized a work) named for its work, else the work itself.
 */
function groupLinks(group: StepGroup): CatalogueLink[] {
  return group.steps.flatMap((step) => {
    if (step.work === null)
      return step.evidence === null ? [] : [step.evidence];
    return [
      { label: step.work.label, href: step.evidence?.href ?? step.work.href },
    ];
  });
}

/** One row of the ledger: a step, or several of one kind on one day. */
function StepRow({
  group,
  unpaid,
}: Readonly<{ group: StepGroup; unpaid: readonly CatalogueWork[] }>) {
  const links = groupLinks(group);
  const count = stepGroupCount(locale, group);
  return (
    <li className="tw-grid tw-gap-x-6 tw-gap-y-1 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-4 sm:tw-grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)]">
      <span className="tw-text-base tw-font-semibold tw-text-iron-50">
        {t(locale, STEP_KEYS[group.step])}
      </span>
      <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-text-sm tw-leading-6 tw-text-iron-200">
        {group.date === null ? null : (
          <time dateTime={group.date}>{formatRecordDate(group.date)}</time>
        )}
        {count === null ? null : <span>{count}</span>}
        {links.length === 0 ? null : (
          <span className="tw-break-words">
            <Links links={links} />
          </span>
        )}
        {unpaid.length > 0 ? (
          <span className="tw-break-words tw-text-iron-300">
            <RichMessage
              messageKey="museum.catalogue.acquisitions.notPaidFor"
              params={{ works: <WorkLinks works={unpaid} /> }}
            />
          </span>
        ) : null}
      </span>
    </li>
  );
}

function Steps({
  acquisition,
}: Readonly<{ acquisition: CatalogueAcquisition }>) {
  const groups = groupedSteps(acquisition.steps);
  if (groups.length === 0) return null;
  const unpaid = unpaidWorks(acquisition);
  // The works no payment names are said once, under the last payments.
  const lastPaid = groups.findLastIndex((group) => group.step === "paid");
  return (
    <Section
      id="steps"
      title={t(locale, "museum.catalogue.acquisitions.steps")}
    >
      <ol className="tw-m-0 tw-max-w-3xl tw-list-none tw-space-y-0 tw-p-0">
        {groups.map((group, index) => (
          <StepRow
            // A step can repeat on another day; its place is its identity.
            key={`${group.step}-${index}`}
            group={group}
            unpaid={index === lastPaid ? unpaid : []}
          />
        ))}
      </ol>
    </Section>
  );
}

/** "Deed of gift" over a single deed, by its instrument; "Signed statements" otherwise. */
function statementsTitle(
  statements: readonly CatalogueSignedStatement[]
): string {
  return statements.length === 1 &&
    statements.every(
      (statement) => statement.instrument === DEED_OF_GIFT_INSTRUMENT
    )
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

/**
 * How the works came to the Museum, in the words of the story the records
 * keep: under the section's heading, without the text's own title, so the
 * method is named in the facts above and never in a title. Notes and
 * citations lay out as in any text on the page.
 */
function Story({
  acquisition,
  resolveLink,
}: Readonly<{
  acquisition: CatalogueAcquisition;
  resolveLink: TextLinkResolver;
}>) {
  if (acquisition.stories.length === 0) return null;
  return (
    <Section
      id={ACQUISITION_STORY_ID}
      title={t(locale, "museum.catalogue.acquisitions.story")}
    >
      <div className="tw-space-y-12">
        {acquisition.stories.map((text, index) => (
          <CatalogueTextBody
            key={text.proof.subjectId}
            text={text}
            anchor={`${ACQUISITION_STORY_ID}-${index + 1}`}
            resolveLink={resolveLink}
          />
        ))}
      </div>
    </Section>
  );
}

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
        <h3 className={SUBHEADING}>{recordLineLabel(line)}</h3>
        {date}
        <RecordProof proof={line.proof} source={source} />
      </div>
    );
  }
  return (
    // The Essays page links an essay kept here as `#record-N`; the Museum's
    // layout opens the entry when the address names it.
    <details
      id={`record-${index}`}
      className="tw-scroll-mt-24 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950"
    >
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

      {/* The account comes before the steps, statements and funding that document it. */}
      <Story acquisition={acquisition} resolveLink={resolveLink} />

      <Steps acquisition={acquisition} />

      <Statements acquisition={acquisition} catalogue={catalogue} />

      {hasFunding(acquisition.funding) ? (
        <Section
          id="funding"
          title={t(locale, "museum.catalogue.acquisitions.funding")}
        >
          <FactList facts={fundingFacts(acquisition, acquisition.funding)} />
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
          {acquisition.stories.map((text) => (
            <div key={text.proof.subjectId} className="tw-space-y-3">
              <h3 className={SUBHEADING}>
                {t(locale, "museum.catalogue.acquisitions.story")}
              </h3>
              <RecordProof proof={text.proof} source={source} />
            </div>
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
