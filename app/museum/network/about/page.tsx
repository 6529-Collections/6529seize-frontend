import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Fragment, type ReactNode } from "react";
import { isAddress, type Address } from "viem";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import { ReadingPage, RichMessage } from "../_reading/ReadingParts";
import { AboutSigners } from "./AboutSigners";
import { collectionToday } from "./aboutFigures";
import { howTheMuseumWorks } from "./aboutTexts";

const locale = DEFAULT_LOCALE;

/** The 6529 Network Museum wave on 6529.io, where gifts are proposed and errors raised. */
const MUSEUM_WAVE_ID = "5f207393-5418-4a75-8738-e40edb44a94d";
const MUSEUM_WAVE_URL = getWavePathRoute(MUSEUM_WAVE_ID);
/** Where a Correction issue is opened in the Museum's repository. */
const CORRECTION_ISSUE_URL =
  "https://github.com/6529-Collections/6529networkmuseum/issues/new/choose";

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.about.title"),
  description: t(locale, "museum.catalogue.about.description"),
  path: museumRoutes.about,
});

const LEAD =
  "tw-m-0 tw-text-xl tw-leading-9 tw-text-iron-100 sm:tw-text-2xl sm:tw-leading-10";
const PROSE = "tw-m-0 tw-text-lg tw-leading-8 tw-text-iron-200";
const SMALL_PROSE = "tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300";
const IDEA_HEADING =
  "tw-m-0 tw-mb-4 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl";
const PRACTICAL_HEADING =
  "tw-m-0 tw-mb-3 tw-text-lg tw-font-semibold tw-leading-7 tw-text-iron-50";

/** One section of the idea: a heading and its paragraphs, then anything it holds. */
function IdeaSection({
  id,
  heading,
  paragraphs,
  children,
}: Readonly<{
  id: string;
  heading: MessageKey;
  paragraphs: readonly MessageKey[];
  children?: ReactNode;
}>) {
  return (
    <section aria-labelledby={id} className="tw-mt-14 tw-max-w-3xl">
      <h2 id={id} className={IDEA_HEADING}>
        {t(locale, heading)}
      </h2>
      <div className="tw-space-y-5">
        {paragraphs.map((key) => (
          <p key={key} className={PROSE}>
            {t(locale, key)}
          </p>
        ))}
      </div>
      {children}
    </section>
  );
}

/** One section of the practical layer, in smaller type. */
function PracticalSection({
  id,
  heading,
  children,
}: Readonly<{ id: string; heading: MessageKey; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="tw-mt-10 tw-max-w-3xl">
      <h2 id={id} className={PRACTICAL_HEADING}>
        {t(locale, heading)}
      </h2>
      {children}
    </section>
  );
}

/** "**Term.** Body", the bold term and the sentence after it. */
function TermItem({
  term,
  children,
}: Readonly<{ term: MessageKey; children: ReactNode }>) {
  return (
    <li className={SMALL_PROSE}>
      <strong className="tw-font-semibold tw-text-iron-100">
        {t(locale, term)}
      </strong>{" "}
      {children}
    </li>
  );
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
        {t(locale, "museum.catalogue.about.page.signers.failed")}
      </p>
      <a href={museumRoutes.about} className={TEXT_LINK}>
        {t(locale, "museum.catalogue.about.page.signers.retry")}
      </a>
    </div>
  );
}

function WaveLink() {
  return (
    <Link href={MUSEUM_WAVE_URL} className={TEXT_LINK}>
      {t(locale, "museum.catalogue.about.page.wave")}
    </Link>
  );
}

function TakePart() {
  const wave = { wave: <WaveLink /> };
  return (
    <ul className="tw-m-0 tw-list-disc tw-space-y-2 tw-pl-5">
      <TermItem term="museum.catalogue.about.page.takePart.vote.term">
        <RichMessage
          messageKey="museum.catalogue.about.page.takePart.vote.body"
          params={wave}
        />
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.memeCard.term">
        {t(locale, "museum.catalogue.about.page.takePart.memeCard.body")}
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.offer.term">
        <RichMessage
          messageKey="museum.catalogue.about.page.takePart.offer.body"
          params={wave}
        />
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.openCall.term">
        {t(locale, "museum.catalogue.about.page.takePart.openCall.body")}
      </TermItem>
      <TermItem term="museum.catalogue.about.page.takePart.build.term">
        {t(locale, "museum.catalogue.about.page.takePart.build.body")}
      </TermItem>
    </ul>
  );
}

function CollectionToday({ catalogue }: Readonly<{ catalogue: Catalogue }>) {
  const today = collectionToday(catalogue);
  return (
    <p className={SMALL_PROSE}>
      {t(locale, "museum.catalogue.about.page.today.counts", {
        works: formatInteger(locale, today.works),
        coming: formatInteger(locale, today.coming),
        artists: formatInteger(locale, today.artists),
        acquisitions: formatInteger(locale, today.acquisitions),
        decisions: formatInteger(locale, today.decisions),
      })}
    </p>
  );
}

function HowTheMuseumWorks({
  groups,
}: Readonly<{ groups: ReturnType<typeof howTheMuseumWorks> }>) {
  return (
    <ul className="tw-m-0 tw-list-disc tw-space-y-3 tw-pl-5">
      {groups.map((group) => (
        <TermItem key={group.key} term={group.term}>
          {t(locale, group.body)}{" "}
          {group.links.map((link, index) => (
            <Fragment key={link.href}>
              {index === 0 ? null : " · "}
              <Link href={link.href} prefetch={false} className={LIST_LINK}>
                {link.label}
              </Link>
            </Fragment>
          ))}
        </TermItem>
      ))}
    </ul>
  );
}

export default async function MuseumAboutPage() {
  await connection();
  const state = await getCatalogue();
  const catalogue = state.status === "ready" ? state.catalogue : null;
  const custody = catalogue?.source.custodyAccount ?? null;
  const safe: Address | null =
    custody !== null && isAddress(custody) ? custody : null;
  // The section is left out when the records file no text it can link.
  const worksGroups = catalogue === null ? [] : howTheMuseumWorks(catalogue);

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.about.title"),
            href: museumRoutes.about,
          },
        ]}
      />
      <header className="tw-max-w-3xl">
        <h1 className="tw-m-0 tw-break-words tw-text-4xl tw-font-semibold tw-leading-[1.05] tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-6xl">
          {t(locale, "museum.catalogue.about.page.title")}
        </h1>
        <p className={`${LEAD} tw-mt-6`}>
          {t(locale, "museum.catalogue.about.page.lead")}
        </p>
        <p className={`${LEAD} tw-mt-5 tw-font-semibold`}>
          {t(locale, "museum.catalogue.about.page.leadClose")}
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
        paragraphs={["museum.catalogue.about.page.museum.p1"]}
      />
      <IdeaSection
        id="chosen"
        heading="museum.catalogue.about.page.chosen.heading"
        paragraphs={["museum.catalogue.about.page.chosen.p1"]}
      />
      <IdeaSection
        id="paid-for"
        heading="museum.catalogue.about.page.paid.heading"
        paragraphs={["museum.catalogue.about.page.paid.p1"]}
      />
      <IdeaSection
        id="held"
        heading="museum.catalogue.about.page.held.heading"
        paragraphs={[
          "museum.catalogue.about.page.held.p1",
          "museum.catalogue.about.page.held.p2",
        ]}
      >
        {safe === null ? <SignersUnavailable /> : <AboutSigners safe={safe} />}
      </IdeaSection>
      <IdeaSection
        id="kept"
        heading="museum.catalogue.about.page.kept.heading"
        paragraphs={[
          "museum.catalogue.about.page.kept.p1",
          "museum.catalogue.about.page.kept.p2",
        ]}
      />
      <IdeaSection
        id="any-front-door"
        heading="museum.catalogue.about.page.doors.heading"
        paragraphs={["museum.catalogue.about.page.doors.p1"]}
      />

      <figure className="tw-m-0 tw-mt-16 tw-max-w-3xl tw-border-x-0 tw-border-y-0 tw-border-l-2 tw-border-solid tw-border-primary-400 tw-pl-6 sm:tw-pl-8">
        <blockquote className="tw-m-0">
          <p className="tw-m-0 tw-text-xl tw-leading-9 tw-text-iron-50 sm:tw-text-2xl sm:tw-leading-10">
            {t(locale, "museum.catalogue.about.page.invitation")}
          </p>
        </blockquote>
        <figcaption className="tw-mt-4 tw-text-base tw-leading-7 tw-text-iron-300">
          <span aria-hidden="true">— </span>
          {t(locale, "museum.catalogue.about.page.invitationBy")}
        </figcaption>
      </figure>

      <div className="tw-mt-16 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-2">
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
          <ul className="tw-m-0 tw-list-disc tw-space-y-2 tw-pl-5">
            {WAYS.map((way) => (
              <TermItem key={way.term} term={way.term}>
                {t(locale, way.body)}
              </TermItem>
            ))}
          </ul>
        </PracticalSection>
        <PracticalSection
          id="take-part"
          heading="museum.catalogue.about.page.takePart.heading"
        >
          <TakePart />
        </PracticalSection>
        <PracticalSection
          id="using-the-images"
          heading="museum.catalogue.about.page.images.heading"
        >
          <p className={SMALL_PROSE}>
            {t(locale, "museum.catalogue.about.page.images.p1")}
          </p>
        </PracticalSection>
        <PracticalSection
          id="check-it-yourself"
          heading="museum.catalogue.about.page.check.heading"
        >
          <p className={SMALL_PROSE}>
            {t(locale, "museum.catalogue.about.page.check.p1")}
          </p>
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
                issue: (
                  <a
                    href={CORRECTION_ISSUE_URL}
                    rel="noreferrer"
                    className={TEXT_LINK}
                  >
                    {t(locale, "museum.catalogue.about.page.corrections.issue")}
                  </a>
                ),
              }}
            />
          </p>
        </PracticalSection>
      </div>
    </ReadingPage>
  );
}
