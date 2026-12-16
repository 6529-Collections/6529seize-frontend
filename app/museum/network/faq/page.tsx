import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { TextContents } from "@/components/museum/catalogue/TextContents";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import {
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  RichMessage,
} from "../_reading/ReadingParts";
import {
  FAQ_SECTIONS,
  faqAddresses,
  type FaqAddress,
  type FaqBlock,
  type FaqQuestion,
} from "./faqContent";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.faq.title"),
  description: t(locale, "museum.catalogue.faq.description"),
  path: museumRoutes.faq,
});

const PROSE = "tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300";
const LIST = "tw-m-0 tw-list-disc tw-space-y-2 tw-pl-5 marker:tw-text-iron-500";
const ITEM = `${PROSE} tw-pl-1`;
const QUESTION =
  "tw-m-0 tw-mb-3 tw-scroll-mt-24 tw-text-lg tw-font-semibold tw-leading-7 tw-text-iron-50";

function Paragraph({
  block,
}: Readonly<{ block: Extract<FaqBlock, { kind: "text" }> }>) {
  const links = block.links;
  if (links === undefined) {
    return <p className={PROSE}>{t(locale, block.text)}</p>;
  }
  const params: Record<string, ReactNode> = {};
  for (const [name, link] of Object.entries(links)) {
    params[name] = (
      <Link key={name} href={link.href} prefetch={false} className={TEXT_LINK}>
        {t(locale, link.label)}
      </Link>
    );
  }
  return (
    <p className={PROSE}>
      <RichMessage messageKey={block.text} params={params} />
    </p>
  );
}

function Block({ block }: Readonly<{ block: FaqBlock }>) {
  switch (block.kind) {
    case "text":
      return <Paragraph block={block} />;
    case "list":
      return (
        <ul className={LIST}>
          {block.items.map((item) => (
            <li key={item} className={ITEM}>
              {t(locale, item)}
            </li>
          ))}
        </ul>
      );
    case "terms":
      return (
        <ul className={LIST}>
          {block.items.map((item) => (
            <li key={item.term} className={ITEM}>
              <strong className="tw-font-semibold tw-text-iron-100">
                {t(locale, item.term)}
              </strong>{" "}
              {t(locale, item.body)}
            </li>
          ))}
        </ul>
      );
  }
}

/** A block's message keys, joined: no two blocks of an answer share them. */
function blockKey(block: FaqBlock): string {
  switch (block.kind) {
    case "text":
      return block.text;
    case "list":
      return block.items.join();
    case "terms":
      return block.items.map((item) => item.term).join();
  }
}

function Question({ question }: Readonly<{ question: FaqQuestion }>) {
  return (
    <div className="tw-mt-10 first:tw-mt-0">
      <h3 id={question.id} className={QUESTION}>
        {t(locale, question.question)}
      </h3>
      <div className="tw-space-y-4">
        {question.blocks.map((block) => (
          <Block key={blockKey(block)} block={block} />
        ))}
      </div>
    </div>
  );
}

function AddressLine({ address }: Readonly<{ address: FaqAddress }>) {
  const link = (
    <a
      href={address.href}
      rel="noreferrer"
      className={
        address.code
          ? `${TEXT_LINK} tw-break-all tw-font-mono tw-text-sm`
          : TEXT_LINK
      }
    >
      {address.value}
    </a>
  );
  return (
    <li className={ITEM}>
      <RichMessage messageKey={address.label} params={{ value: link }} />
    </li>
  );
}

/**
 * Questions about the Museum and 6529 Provenance, answered in plain words,
 * then the addresses the answers name. The page reads nothing from the
 * registry: its facts are those of release 1.
 */
export default function MuseumFaqPage() {
  const title = t(locale, "museum.catalogue.faq.title");
  const addresses = faqAddresses((block) => formatInteger(locale, block));
  const addressesHeading = t(locale, "museum.catalogue.faq.addresses.heading");
  // The page is long: a contents list of its sections, in their own words.
  const contents = [
    ...FAQ_SECTIONS.map((section) => ({
      id: section.id,
      label: t(locale, section.heading),
    })),
    { id: "addresses", label: addressesHeading },
  ];
  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          { label: title, href: museumRoutes.faq },
        ]}
      />
      <ReadingHeader title={title} />
      <TextContents headings={contents} />
      {FAQ_SECTIONS.map((section) => (
        <ReadingSection
          key={section.id}
          id={section.id}
          heading={t(locale, section.heading)}
        >
          {section.questions.map((question) => (
            <Question key={question.id} question={question} />
          ))}
        </ReadingSection>
      ))}
      <ReadingSection id="addresses" heading={addressesHeading}>
        <ul className={LIST}>
          {addresses.map((address) => (
            <AddressLine key={address.key} address={address} />
          ))}
        </ul>
      </ReadingSection>
    </ReadingPage>
  );
}
