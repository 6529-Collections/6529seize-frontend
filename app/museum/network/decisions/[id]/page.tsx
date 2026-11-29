import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Fragment } from "react";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { WorkCard } from "@/components/museum/catalogue/WorkCard";
import { LIST_LINK, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueDecision,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";
import { WorkGrid } from "../../artists/_components/CatalogueParts";
import { findBySegment } from "../../_reading/params";
import {
  LinkList,
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  ReadingUnavailable,
  RecordBlock,
  RichMessage,
} from "../../_reading/ReadingParts";
import {
  isEmptyLayout,
  layoutText,
  ReadingText,
} from "../../_reading/ReadingText";
import { textLinkResolver } from "../../_reading/textLinks";
import { listSegments, museumDate } from "../../_reading/museumText";
import {
  decisionDescription,
  decisionKindWord,
  decisionLead,
  decisionVotersText,
  type DecisionLead,
} from "../decisionLead";
import { decisionWorks } from "../decisionList";
import { decisionName } from "@/components/museum/catalogue/decisionName";
import { StandardsSection } from "@/components/museum/catalogue/standards/StandardsSection";

const locale = DEFAULT_LOCALE;

interface DecisionPageProps {
  readonly params: Promise<{ id: string }>;
}

type Loaded =
  | {
      readonly status: "ready";
      readonly catalogue: Catalogue;
      readonly decision: CatalogueDecision;
    }
  | { readonly status: "unavailable" }
  | { readonly status: "missing" };

async function loadDecision(
  params: DecisionPageProps["params"]
): Promise<Loaded> {
  const { id } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return { status: "unavailable" };
  const decision = findBySegment(id, (value) =>
    state.catalogue.decisionById(value)
  );
  return decision === null
    ? { status: "missing" }
    : { status: "ready", catalogue: state.catalogue, decision };
}

export async function generateMetadata({
  params,
}: DecisionPageProps): Promise<Metadata> {
  await connection();
  const loaded = await loadDecision(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.decisions.title"),
      description: t(locale, "museum.catalogue.decisions.description"),
      path: museumRoutes.decisions,
      robots: { index: false },
    });
  }
  const { decision } = loaded;
  return museumMetadata({
    title: decisionName(decision),
    description: decisionDescription(decision),
    path: decision.href,
  });
}

/** "On 18 November 2026 the 6529 Network voted to accept the gift of …". */
function LeadSentence({ lead }: Readonly<{ lead: DecisionLead }>) {
  const date = museumDate(lead.date);
  const subject = (
    <>
      {listSegments(lead.subjects).map((segment, position) =>
        segment.kind === "item" ? (
          <Link
            key={`item-${segment.index}`}
            href={segment.item.href}
            prefetch={false}
            className={TEXT_LINK}
          >
            {segment.item.label}
          </Link>
        ) : (
          // Separators repeat (", "); their place in the list is their identity.
          <Fragment key={`separator-${position}`}>{segment.text}</Fragment>
        )
      )}
    </>
  );
  return (
    <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-100 sm:tw-text-xl sm:tw-leading-9">
      <RichMessage
        messageKey={lead.frame}
        params={{
          date:
            date === null ? "" : <time dateTime={lead.date ?? ""}>{date}</time>,
          action:
            lead.action === null ? (
              ""
            ) : (
              <RichMessage messageKey={lead.action} params={{ subject }} />
            ),
        }}
      />
    </p>
  );
}

/** Outcome, voters and the Wave, each only when recorded. */
function DecisionFacts({
  decision,
}: Readonly<{ decision: CatalogueDecision }>) {
  const voters = decisionVotersText(decision);
  if (decision.outcome === null && voters === null && decision.wave === null) {
    return null;
  }
  return (
    <div
      aria-label={t(locale, "museum.catalogue.decisions.facts")}
      role="group"
      className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-sm tw-leading-6"
    >
      {decision.outcome === null ? null : (
        <StatusLabel status={decision.outcome} />
      )}
      {voters === null ? null : (
        <span className="tw-text-iron-300">{voters}</span>
      )}
      {decision.wave === null ? null : (
        <a
          href={decision.wave.href}
          rel="noreferrer"
          className={`tw-inline-flex tw-min-h-11 tw-items-center ${TEXT_LINK}`}
        >
          {t(locale, "museum.catalogue.decisions.wave")}
        </a>
      )}
    </div>
  );
}

/** The acquisitions or policies that followed, under a singular or plural noun. */
function FollowedSection({
  id,
  links,
  one,
  many,
}: Readonly<{
  id: string;
  links: readonly CatalogueLink[];
  one: MessageKey;
  many: MessageKey;
}>) {
  if (links.length === 0) return null;
  return (
    <ReadingSection
      id={id}
      heading={t(locale, links.length === 1 ? one : many)}
    >
      <LinkList links={links} linkClassName={LIST_LINK} />
    </ReadingSection>
  );
}

export default async function DecisionPage({ params }: DecisionPageProps) {
  await connection();
  const loaded = await loadDecision(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return (
      <ReadingUnavailable
        title={t(locale, "museum.catalogue.decisions.title")}
        retryHref={museumRoutes.decisions}
      />
    );
  }
  const { catalogue, decision } = loaded;
  const lead = decisionLead(decision);
  const layout =
    decision.text === null ? null : layoutText(decision.text.markdown);
  const works = decisionWorks(catalogue, decision);

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.decisions.title"),
            href: museumRoutes.decisions,
          },
          { label: decisionName(decision), href: decision.href },
        ]}
      />
      <article>
        <ReadingHeader
          eyebrow={decisionKindWord(decision)}
          title={decision.title}
        >
          {lead === null ? null : <LeadSentence lead={lead} />}
          <DecisionFacts decision={decision} />
        </ReadingHeader>

        {works.length === 0 ? null : (
          <section aria-labelledby="works" className="tw-mt-12 tw-min-w-0">
            <h2
              id="works"
              className="tw-m-0 tw-mb-6 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
            >
              {t(
                locale,
                works.length === 1
                  ? "museum.catalogue.decisions.work"
                  : "museum.catalogue.decisions.works"
              )}
            </h2>
            <WorkGrid>
              {works.map((work) => (
                <li key={work.id} className="tw-min-w-0">
                  <WorkCard work={work} headingLevel={3} />
                </li>
              ))}
            </WorkGrid>
          </section>
        )}

        {layout === null || isEmptyLayout(layout) ? null : (
          <ReadingSection
            id="proposal"
            heading={t(locale, "museum.catalogue.decisions.proposal")}
          >
            <ReadingText
              layout={layout}
              headings="nested"
              subtitle
              sourcePath={decision.text?.path ?? null}
              resolveLink={textLinkResolver(catalogue, decision.href)}
            />
          </ReadingSection>
        )}

        <FollowedSection
          id="acquisitions"
          links={decision.acquisitions}
          one="museum.catalogue.decisions.acquisition"
          many="museum.catalogue.decisions.acquisitions"
        />
        <FollowedSection
          id="policies"
          links={decision.policies}
          one="museum.catalogue.decisions.policy"
          many="museum.catalogue.decisions.policies"
        />

        {decision.decidedBy === "museum" ? null : (
          <ReadingSection
            id="voting"
            heading={t(locale, "museum.catalogue.decisions.voting.heading")}
          >
            <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300">
              {t(locale, "museum.catalogue.decisions.voting.body")}
            </p>
          </ReadingSection>
        )}

        <StandardsSection
          standards={catalogue.standardsFor(
            decision.proof.subjectId,
            decision.href
          )}
        />
        <RecordBlock proof={decision.proof} source={catalogue.source} />
      </article>
    </ReadingPage>
  );
}
