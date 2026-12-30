import {
  museumDay,
  museumText,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { isAddress, type Address } from "viem";
import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAboutText,
} from "@/lib/museum/catalogue/types";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";
import { ReadingPage, RichMessage } from "../_reading/ReadingParts";
import { textLinkResolver, type TextLinkResolver } from "../_reading/textLinks";
import {
  CheckLinks,
  CollectionToday,
  ImagesLinks,
  MUSEUM_WAVE_URL,
  SMALL_PROSE,
  TakePartLinks,
  WorksLinks,
} from "./AboutPractical";
import { AboutSigners } from "./AboutSigners";
import {
  CHECK_SECTION,
  IMAGES_SECTION,
  isHeldSection,
  linkedPages,
  statementLayout,
  TAKE_PART_SECTION,
  WORKS_SECTION,
  type StatementLayout,
  type StatementSection,
} from "./aboutStatement";
import {
  aboutStatement,
  howTheMuseumWorks,
  statementWorks,
} from "./aboutTexts";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.about.title"),
  description: t(locale, "museum.catalogue.about.description"),
  path: museumRoutes.about,
});

const TITLE =
  "tw-m-0 tw-break-words tw-text-4xl tw-font-semibold tw-leading-[1.05] tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-6xl";
const LEAD =
  "tw-m-0 tw-text-xl tw-leading-9 tw-text-iron-100 sm:tw-text-2xl sm:tw-leading-10";
const PROSE = "tw-m-0 tw-text-lg tw-leading-8 tw-text-iron-200";
const QUOTE =
  "tw-m-0 tw-text-xl tw-leading-9 tw-text-iron-50 sm:tw-text-2xl sm:tw-leading-10";
const IDEA_HEADING =
  "tw-m-0 tw-mb-4 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl";
const PRACTICAL_HEADING =
  "tw-m-0 tw-mb-3 tw-text-lg tw-font-semibold tw-leading-7 tw-text-iron-50";
/** Every bulleted list in the practical layer: one leading, one item gap. */
const PRACTICAL_LIST = "tw-m-0 tw-list-disc tw-space-y-2 tw-pl-5";

/* The statement's Markdown in the same type as the draft's words. */
const LEAD_MARKDOWN =
  "[&_p]:tw-text-xl [&_p]:tw-leading-9 [&_p]:tw-text-iron-100 sm:[&_p]:tw-text-2xl sm:[&_p]:tw-leading-10";
const IDEA_MARKDOWN = "[&_p]:tw-text-lg [&_p]:tw-leading-8";
const QUOTE_MARKDOWN =
  "[&_p]:tw-text-xl [&_p]:tw-leading-9 [&_p]:tw-text-iron-50 sm:[&_p]:tw-text-2xl sm:[&_p]:tw-leading-10";
const PRACTICAL_MARKDOWN =
  "[&_li]:tw-leading-7 [&_li]:tw-text-iron-300 [&_p]:tw-text-iron-300 [&_strong]:tw-font-semibold [&_strong]:tw-text-iron-100";
const INLINE_MARKDOWN = "tw-inline [&_p]:tw-inline [&_p]:tw-text-iron-300";

/** A section of the idea: its heading, then what it holds. */
function IdeaFrame({
  id,
  heading,
  children,
}: Readonly<{ id: string; heading: ReactNode; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="tw-mt-14 tw-max-w-3xl">
      <h2 id={id} className={IDEA_HEADING}>
        {heading}
      </h2>
      {children}
    </section>
  );
}

/** One section of the idea: a heading and its paragraphs, then anything it holds. */
function IdeaSection({
  id,
  heading,
  paragraphs,
  params,
  children,
}: Readonly<{
  id: string;
  heading: MessageKey;
  paragraphs: readonly MessageKey[];
  params?: Readonly<Record<string, string>>;
  children?: ReactNode;
}>) {
  return (
    <IdeaFrame id={id} heading={museumText(heading)}>
      <div className="tw-space-y-5">
        {paragraphs.map((key) => (
          <p key={key} className={PROSE}>
            {museumText(key, params)}
          </p>
        ))}
      </div>
      {children}
    </IdeaFrame>
  );
}

/**
 * A section of the practical layer, in smaller type, on a narrower measure
 * than the idea's so its lines stay near 68 characters.
 */
function PracticalFrame({
  id,
  heading,
  children,
}: Readonly<{ id: string; heading: ReactNode; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="tw-mt-10 tw-max-w-[34rem]">
      <h2 id={id} className={PRACTICAL_HEADING}>
        {heading}
      </h2>
      {children}
    </section>
  );
}

function PracticalSection({
  id,
  heading,
  children,
}: Readonly<{ id: string; heading: MessageKey; children: ReactNode }>) {
  return (
    <PracticalFrame id={id} heading={museumText(heading)}>
      {children}
    </PracticalFrame>
  );
}

/**
 * The practical layer, under a rule. Its links, the statement's among them,
 * share one underline.
 */
function PracticalLayer({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="tw-mt-16 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-2 [&_a]:tw-decoration-primary-300/40">
      {children}
    </div>
  );
}

/** "**Term.** Body", the bold term and the sentence after it. */
function TermRow({
  term,
  children,
}: Readonly<{ term: ReactNode; children: ReactNode }>) {
  return (
    <li className={`${SMALL_PROSE} tw-pl-1`}>
      <strong className="tw-font-semibold tw-text-iron-100">{term}</strong>{" "}
      {children}
    </li>
  );
}

function TermItem({
  term,
  children,
}: Readonly<{ term: MessageKey; children: ReactNode }>) {
  return <TermRow term={museumText(term)}>{children}</TermRow>;
}

const WAYS: readonly { term: MessageKey; body: MessageKey }[] = [
  {
    term: "museum.catalogue.about.page.ways.gift.term",
    body: "museum.catalogue.about.page.ways.gift.body",
  },
  {
    term: "museum.catalogue.about.page.ways.communityPurchase.term",
    body: "museum.catalogue.about.page.ways.communityPurchase.body",
  },
  {
    term: "museum.catalogue.about.page.ways.memeCardFunding.term",
    body: "museum.catalogue.about.page.ways.memeCardFunding.body",
  },
  {
    term: "museum.catalogue.about.page.ways.openCall.term",
    body: "museum.catalogue.about.page.ways.openCall.body",
  },
];

/**
 * In the signers' place when the records name no single Safe, or cannot be
 * read: the paragraph above promises a list, so the box says why there is
 * none. A full reload asks the registry again.
 */
function SignersUnavailable() {
  return (
    <div className="tw-mt-6 tw-flex tw-max-w-3xl tw-flex-wrap tw-items-center tw-gap-4 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-4 sm:tw-px-6">
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
        {museumText("museum.catalogue.about.page.signers.failed")}
      </p>
      <a href={museumRoutes.about} className={TEXT_LINK}>
        {museumText("museum.catalogue.about.page.signers.retry")}
      </a>
    </div>
  );
}

function Signers({ safe }: Readonly<{ safe: Address | null }>) {
  return safe === null ? <SignersUnavailable /> : <AboutSigners safe={safe} />;
}

function WaveLink() {
  return (
    <Link href={MUSEUM_WAVE_URL} className={TEXT_LINK}>
      {museumText("museum.catalogue.about.page.wave")}
    </Link>
  );
}

function TakePart() {
  const wave = { wave: <WaveLink /> };
  return (
    <ul className={PRACTICAL_LIST}>
      <TermItem term="museum.catalogue.about.page.takePart.vote.term">
        <RichMessage
          messageKey="museum.catalogue.about.page.takePart.vote.body"
          params={wave}
        />
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.memeCard.term">
        {museumText("museum.catalogue.about.page.takePart.memeCard.body")}
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.offer.term">
        <RichMessage
          messageKey="museum.catalogue.about.page.takePart.offer.body"
          params={wave}
        />
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.openCall.term">
        {museumText("museum.catalogue.about.page.takePart.openCall.body")}
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.build.term">
        {museumText("museum.catalogue.about.page.takePart.build.body")}
      </TermItem>
    </ul>
  );
}

type WorksGroups = ReturnType<typeof howTheMuseumWorks>;

function WorksGroupItem({ group }: Readonly<{ group: WorksGroups[number] }>) {
  return (
    <TermItem term={group.term}>
      {museumText(group.body)} <WorksLinks links={group.links} />
    </TermItem>
  );
}

function HowTheMuseumWorks({ groups }: Readonly<{ groups: WorksGroups }>) {
  return (
    <ul className={PRACTICAL_LIST}>
      {groups.map((group) => (
        <WorksGroupItem key={group.key} group={group} />
      ))}
    </ul>
  );
}

/** The invitation, as a pull quote, signed when it is. */
function InvitationFigure({
  by,
  children,
}: Readonly<{ by: ReactNode; children: ReactNode }>) {
  return (
    <figure className="tw-m-0 tw-mt-16 tw-max-w-3xl tw-border-x-0 tw-border-y-0 tw-border-l-2 tw-border-solid tw-border-primary-400 tw-pl-6 sm:tw-pl-8">
      <blockquote className="tw-m-0">{children}</blockquote>
      {by === null ? null : (
        <figcaption className="tw-mt-4 tw-text-base tw-leading-7 tw-text-iron-300">
          <span aria-hidden="true">— </span>
          {by}
        </figcaption>
      )}
    </figure>
  );
}

/** The page in its draft words, while the records hold no About statement. */
function DraftAbout({
  catalogue,
  safe,
}: Readonly<{ catalogue: Catalogue | null; safe: Address | null }>) {
  // The Questions line needs no records, so the section shows even when the
  // registry could not be read.
  const worksGroups = howTheMuseumWorks(
    catalogue ?? { aboutTexts: [], policies: [] }
  );
  return (
    <>
      <header className="tw-max-w-3xl">
        <h1 className={TITLE}>
          {museumText("museum.catalogue.about.page.title")}
        </h1>
        <p className={`${LEAD} tw-mt-6`}>
          {museumText("museum.catalogue.about.page.lead")}
        </p>
        <p className={`${LEAD} tw-mt-5 tw-font-semibold`}>
          {museumText("museum.catalogue.about.page.leadClose")}
        </p>
      </header>

      <IdeaSection
        id="art-of-the-network"
        heading="museum.catalogue.about.page.art.heading"
        paragraphs={[
          "museum.catalogue.about.page.art.p1",
          "museum.catalogue.about.page.art.p2",
        ]}
      />
      <IdeaSection
        id="museum-of-the-network"
        heading="museum.catalogue.about.page.museum.heading"
        paragraphs={[
          "museum.catalogue.about.page.museum.p1",
          "museum.catalogue.about.page.museum.p2",
        ]}
      />
      <IdeaSection
        id="chosen"
        heading="museum.catalogue.about.page.chosen.heading"
        paragraphs={[
          "museum.catalogue.about.page.chosen.p1",
          "museum.catalogue.about.page.chosen.p2",
        ]}
      />
      <IdeaSection
        id="paid-for"
        heading="museum.catalogue.about.page.paid.heading"
        paragraphs={[
          "museum.catalogue.about.page.paid.p1",
          "museum.catalogue.about.page.paid.p2",
        ]}
      />
      <IdeaSection
        id="held"
        heading="museum.catalogue.about.page.held.heading"
        paragraphs={[
          "museum.catalogue.about.page.held.p1",
          "museum.catalogue.about.page.held.oneWay",
          "museum.catalogue.about.page.held.heritage",
          "museum.catalogue.about.page.held.p2",
        ]}
      >
        <Signers safe={safe} />
      </IdeaSection>
      <IdeaSection
        id="kept"
        heading="museum.catalogue.about.page.kept.heading"
        paragraphs={
          ONCHAIN_MUSEUM_NETWORK.testnet
            ? [
                "museum.catalogue.about.page.kept.meaning",
                "museum.catalogue.about.page.kept.p1",
                "museum.catalogue.about.page.kept.p2",
              ]
            : [
                "museum.catalogue.about.page.kept.meaning",
                "museum.catalogue.about.page.kept.p1",
              ]
        }
        params={{ network: ONCHAIN_MUSEUM_NETWORK.name }}
      />
      <IdeaSection
        id="any-front-door"
        heading="museum.catalogue.about.page.doors.heading"
        paragraphs={["museum.catalogue.about.page.doors.p1"]}
      />

      <InvitationFigure
        by={museumText("museum.catalogue.about.page.invitationBy")}
      >
        <p className={QUOTE}>
          {museumText("museum.catalogue.about.page.invitation")}
        </p>
      </InvitationFigure>

      <PracticalLayer>
        {catalogue === null ? null : (
          <PracticalSection
            id="the-collection-today"
            heading="museum.catalogue.about.page.today.heading"
          >
            <CollectionToday catalogue={catalogue} />
          </PracticalSection>
        )}
        <PracticalSection
          id="how-works-come-in"
          heading="museum.catalogue.about.page.ways.heading"
        >
          <ul className={PRACTICAL_LIST}>
            {WAYS.map((way) => (
              <TermItem key={way.term} term={way.term}>
                {museumText(way.body)}
              </TermItem>
            ))}
          </ul>
        </PracticalSection>
        <PracticalSection
          id="take-part"
          heading="museum.catalogue.about.page.takePart.heading"
        >
          <TakePart />
          <TakePartLinks catalogue={catalogue} />
        </PracticalSection>
        <PracticalSection
          id="using-the-images"
          heading="museum.catalogue.about.page.images.heading"
        >
          <p className={SMALL_PROSE}>
            {museumText("museum.catalogue.about.page.images.p1")}
          </p>
          <ImagesLinks />
        </PracticalSection>
        <PracticalSection
          id="check-it-yourself"
          heading="museum.catalogue.about.page.check.heading"
        >
          <p className={SMALL_PROSE}>
            {museumText("museum.catalogue.about.page.check.p1")}
          </p>
          <CheckLinks catalogue={catalogue} />
        </PracticalSection>
        {worksGroups.length === 0 ? null : (
          <PracticalSection
            id="how-the-museum-works"
            heading="museum.catalogue.about.page.works.heading"
          >
            <HowTheMuseumWorks groups={worksGroups} />
          </PracticalSection>
        )}
        <PracticalSection
          id="corrections"
          heading="museum.catalogue.about.page.corrections.heading"
        >
          <p className={SMALL_PROSE}>
            <RichMessage
              messageKey="museum.catalogue.about.page.corrections.p1"
              params={{
                wave: <WaveLink />,
                // Plain words: the Museum's site carries no GitHub links.
                issue: museumText(
                  "museum.catalogue.about.page.corrections.issue"
                ),
              }}
            />
          </p>
        </PracticalSection>
      </PracticalLayer>
    </>
  );
}

/** How the statement's links resolve: through the catalogue, from its path. */
interface Reading {
  readonly resolveLink: TextLinkResolver;
  readonly sourcePath: string | undefined;
}

/** Part of the statement, its verified words, in the type `className` gives. */
function StatementText({
  markdown,
  className,
  reading,
}: Readonly<{ markdown: string; className: string; reading: Reading }>) {
  if (markdown === "") return null;
  return (
    <MuseumMarkdown
      sourcePath={reading.sourcePath}
      resolveLink={reading.resolveLink}
      className={`tw-break-words ${className}`}
    >
      {markdown}
    </MuseumMarkdown>
  );
}

function StatementHeader({
  layout,
  reading,
  published,
}: Readonly<{
  layout: StatementLayout;
  reading: Reading;
  published: CatalogueAboutText["text"]["published"];
}>) {
  const date = museumDay(published);
  return (
    <header className="tw-max-w-3xl">
      <h1 className={TITLE}>{layout.title}</h1>
      {date === null ? null : (
        <p className="tw-m-0 tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-400">
          <time dateTime={published ?? undefined}>{date}</time>
          {" · "}
          <Link href={museumRoutes.faq} prefetch={false} className={TEXT_LINK}>
            {museumText("museum.catalogue.shell.footer.faqLink")}
          </Link>
          <br />
          {museumText("museum.catalogue.faq.museum.provenance.p3")}
        </p>
      )}
      <StatementText
        markdown={layout.lead}
        className={`${LEAD_MARKDOWN} tw-mt-6`}
        reading={reading}
      />
      {layout.leadClose === null ? null : (
        <StatementText
          markdown={layout.leadClose}
          className={`${LEAD_MARKDOWN} tw-mt-5 [&_p]:tw-font-semibold`}
          reading={reading}
        />
      )}
    </header>
  );
}

/**
 * "How the Museum works" in the statement's words, each line followed by
 * the links of the kind of text it names. When the section is not such a
 * list, its words come first and the lines of links after them.
 */
function StatementWorks({
  markdown,
  groups,
  reading,
}: Readonly<{ markdown: string; groups: WorksGroups; reading: Reading }>) {
  const works = statementWorks(markdown, groups);
  if (works === null) {
    return (
      <div className="tw-space-y-4">
        <StatementText
          markdown={markdown}
          className={PRACTICAL_MARKDOWN}
          reading={reading}
        />
        {groups.length === 0 ? null : <HowTheMuseumWorks groups={groups} />}
      </div>
    );
  }
  return (
    <ul className={PRACTICAL_LIST}>
      {works.lines.map((line) => (
        <TermRow key={line.term} term={line.term}>
          <StatementText
            markdown={line.markdown}
            className={INLINE_MARKDOWN}
            reading={reading}
          />{" "}
          <WorksLinks links={line.links} />
        </TermRow>
      ))}
      {works.rest.map((group) => (
        <WorksGroupItem key={group.key} group={group} />
      ))}
    </ul>
  );
}

/** The statement's words in a section of the practical layer, then its links. */
function StatementPractical({
  section,
  catalogue,
  groups,
  reading,
}: Readonly<{
  section: StatementSection;
  catalogue: Catalogue;
  groups: WorksGroups;
  reading: Reading;
}>) {
  if (section.id === WORKS_SECTION) {
    return (
      <StatementWorks
        markdown={section.markdown}
        groups={groups}
        reading={reading}
      />
    );
  }
  return (
    <>
      <StatementText
        markdown={section.markdown}
        className={PRACTICAL_MARKDOWN}
        reading={reading}
      />
      <StatementLinks section={section} catalogue={catalogue} />
    </>
  );
}

/**
 * The line of links after "Take part", "Using the images" or "Check it
 * yourself", without the pages the section's own words already link.
 */
function StatementLinks({
  section,
  catalogue,
}: Readonly<{ section: StatementSection; catalogue: Catalogue }>) {
  const given = linkedPages(section.markdown);
  switch (section.id) {
    case TAKE_PART_SECTION:
      return <TakePartLinks catalogue={catalogue} given={given} />;
    case IMAGES_SECTION:
      return <ImagesLinks given={given} />;
    case CHECK_SECTION:
      return <CheckLinks catalogue={catalogue} given={given} />;
    default:
      return null;
  }
}

/**
 * Where the page's words come from: the About statement's title, linked to
 * its record, and its date.
 */
function StatementSource({
  statement,
}: Readonly<{ statement: CatalogueAboutText }>) {
  const published = statement.text.published;
  const date = museumDay(published);
  const title = (
    <Link href={statement.href} prefetch={false} className={TEXT_LINK}>
      {statement.title}
    </Link>
  );
  return (
    <p className="tw-m-0 tw-mt-10 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
      {date === null ? (
        <RichMessage
          messageKey="museum.catalogue.about.page.sourceNoDate"
          params={{ title }}
        />
      ) : (
        <RichMessage
          messageKey="museum.catalogue.about.page.source"
          params={{
            title,
            date: <time dateTime={published ?? undefined}>{date}</time>,
          }}
        />
      )}
    </p>
  );
}

/**
 * The page in the words of the About statement the records hold, with the
 * live parts where the draft has them: the signers after the section on
 * custody, the counts first in the practical layer, the links to the
 * Museum's texts in "How the Museum works", and the links after "Take
 * part", "Using the images" and "Check it yourself". A line before the rule
 * names the statement.
 */
function StatementAbout({
  catalogue,
  layout,
  reading,
  statement,
  safe,
}: Readonly<{
  catalogue: Catalogue;
  layout: StatementLayout;
  reading: Reading;
  statement: CatalogueAboutText;
  safe: Address | null;
}>) {
  const groups = howTheMuseumWorks(catalogue);
  return (
    <>
      <StatementHeader
        layout={layout}
        reading={reading}
        published={statement.text.published}
      />
      {layout.idea.map((section) => (
        <IdeaFrame key={section.id} id={section.id} heading={section.heading}>
          <StatementText
            markdown={section.markdown}
            className={IDEA_MARKDOWN}
            reading={reading}
          />
          {isHeldSection(section.id) ? <Signers safe={safe} /> : null}
        </IdeaFrame>
      ))}
      {layout.invitation === null ? null : (
        <InvitationFigure by={layout.invitation.by}>
          <StatementText
            markdown={layout.invitation.markdown}
            className={QUOTE_MARKDOWN}
            reading={reading}
          />
        </InvitationFigure>
      )}
      <StatementSource statement={statement} />
      <PracticalLayer>
        <PracticalSection
          id="the-collection-today"
          heading="museum.catalogue.about.page.today.heading"
        >
          <CollectionToday catalogue={catalogue} />
        </PracticalSection>
        {layout.practical.map((section) => (
          <PracticalFrame
            key={section.id}
            id={section.id}
            heading={section.heading}
          >
            <StatementPractical
              section={section}
              catalogue={catalogue}
              groups={groups}
              reading={reading}
            />
          </PracticalFrame>
        ))}
      </PracticalLayer>
    </>
  );
}

/** The About statement and its layout, when the records hold one the page can use. */
function statementOf(catalogue: Catalogue) {
  const text = aboutStatement(catalogue.aboutTexts);
  if (text === null) return null;
  const layout = statementLayout(text.text.markdown);
  if (layout === null) return null;
  const reading: Reading = {
    resolveLink: textLinkResolver(catalogue, museumRoutes.about),
    sourcePath: text.text.path ?? undefined,
  };
  return { catalogue, layout, reading, statement: text };
}

export default async function MuseumAboutPage() {
  await connection();
  const state = await getCatalogue();
  const catalogue = state.status === "ready" ? state.catalogue : null;
  const custody = catalogue?.source.custodyAccount ?? null;
  const safe: Address | null =
    custody !== null && isAddress(custody) ? custody : null;
  const statement = catalogue === null ? null : statementOf(catalogue);

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.about.title",
            href: museumRoutes.about,
          },
        ]}
      />
      {statement === null ? (
        <DraftAbout catalogue={catalogue} safe={safe} />
      ) : (
        <StatementAbout {...statement} safe={safe} />
      )}
    </ReadingPage>
  );
}
