import {
  museumDay,
  museumText,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { Catalogue, CatalogueEssay } from "@/lib/museum/catalogue/types";
import { articleJsonLd } from "../../_reading/articleJsonLd";
import { findBySegment } from "../../_reading/params";
import {
  LinkList,
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  ReadingUnavailable,
  RecordBlock,
} from "../../_reading/ReadingParts";
import { layoutText, ReadingText } from "../../_reading/ReadingText";
import { textLinkResolver } from "../../_reading/textLinks";
import { plainHeading } from "../../_reading/museumText";
import { essayDescription, essayPublicationDay } from "../essayList";

const locale = DEFAULT_LOCALE;

interface EssayPageProps {
  readonly params: Promise<{ slug: string }>;
}

type Loaded =
  | {
      readonly status: "ready";
      readonly catalogue: Catalogue;
      readonly essay: CatalogueEssay;
    }
  | { readonly status: "unavailable" }
  | { readonly status: "missing" };

async function loadEssay(params: EssayPageProps["params"]): Promise<Loaded> {
  const { slug } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return { status: "unavailable" };
  const essay = findBySegment(slug, (value) =>
    state.catalogue.essayBySlug(value)
  );
  return essay === null
    ? { status: "missing" }
    : { status: "ready", catalogue: state.catalogue, essay };
}

export async function generateMetadata({
  params,
}: EssayPageProps): Promise<Metadata> {
  await connection();
  const loaded = await loadEssay(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.essays.title"),
      description: t(locale, "museum.catalogue.essays.description"),
      path: museumRoutes.essays,
      robots: { index: false },
    });
  }
  const { essay } = loaded;
  return museumMetadata({
    title: essay.title,
    description: essayDescription(essay),
    path: essay.href,
  });
}

export default async function EssayPage({ params }: EssayPageProps) {
  await connection();
  const loaded = await loadEssay(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return (
      <ReadingUnavailable
        title={museumText("museum.catalogue.essays.title")}
        retryHref={museumRoutes.essays}
      />
    );
  }
  const { catalogue, essay } = loaded;
  const layout = layoutText(essay.text.markdown);
  const published = museumDay(essayPublicationDay(essay));

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.essays.title",
            href: museumRoutes.essays,
          },
          { label: essay.title, href: essay.href },
        ]}
      />
      <article>
        <ReadingHeader
          eyebrow={museumText("museum.catalogue.essays.eyebrow")}
          title={essay.title}
        >
          {layout.subtitle === null ? null : (
            <p
              lang="en-US"
              className="tw-m-0 tw-mt-4 tw-text-lg tw-leading-8 tw-text-iron-200 sm:tw-text-xl sm:tw-leading-9"
            >
              {plainHeading(layout.subtitle)}
            </p>
          )}
          {published === null ? null : (
            <p className="tw-m-0 tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-400">
              {museumText("museum.catalogue.essays.published", {
                date: published,
              })}
            </p>
          )}
        </ReadingHeader>
        <ReadingText
          layout={layout}
          headings="document"
          sourcePath={essay.text.path}
          resolveLink={textLinkResolver(catalogue, essay.href)}
        />
        {essay.about.length === 0 ? null : (
          <ReadingSection
            id="about"
            heading={museumText("museum.catalogue.essays.about")}
          >
            <LinkList links={essay.about} linkClassName={LIST_LINK} />
          </ReadingSection>
        )}
        <RecordBlock proof={essay.proof} source={catalogue.source} />
      </article>
      <JsonLd
        data={articleJsonLd({
          headline: essay.title,
          path: essay.href,
          description: essayDescription(essay),
          published: essay.text.published,
        })}
      />
    </ReadingPage>
  );
}
