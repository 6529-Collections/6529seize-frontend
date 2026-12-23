import { museumText } from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAboutText,
} from "@/lib/museum/catalogue/types";
import { articleJsonLd } from "../../_reading/articleJsonLd";
import { plainHeading } from "../../_reading/museumText";
import { findBySegment } from "../../_reading/params";
import {
  ReadingHeader,
  ReadingPage,
  ReadingUnavailable,
  RecordBlock,
} from "../../_reading/ReadingParts";
import { layoutText, ReadingText } from "../../_reading/ReadingText";
import { textLinkResolver } from "../../_reading/textLinks";
import { aboutTextDescription } from "../aboutTexts";

const locale = DEFAULT_LOCALE;

interface AboutTextPageProps {
  readonly params: Promise<{ slug: string }>;
}

type Loaded =
  | {
      readonly status: "ready";
      readonly catalogue: Catalogue;
      readonly aboutText: CatalogueAboutText;
    }
  | { readonly status: "unavailable" }
  | { readonly status: "missing" };

async function loadAboutText(
  params: AboutTextPageProps["params"]
): Promise<Loaded> {
  const { slug } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return { status: "unavailable" };
  const aboutText = findBySegment(slug, (value) =>
    state.catalogue.aboutTextBySlug(value)
  );
  return aboutText === null
    ? { status: "missing" }
    : { status: "ready", catalogue: state.catalogue, aboutText };
}

export async function generateMetadata({
  params,
}: AboutTextPageProps): Promise<Metadata> {
  await connection();
  const loaded = await loadAboutText(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.about.title"),
      description: t(locale, "museum.catalogue.about.description"),
      path: museumRoutes.about,
      robots: { index: false },
    });
  }
  const { aboutText } = loaded;
  return museumMetadata({
    title: aboutText.title,
    description: aboutTextDescription(aboutText),
    path: aboutText.href,
  });
}

export default async function AboutTextPage({ params }: AboutTextPageProps) {
  await connection();
  const loaded = await loadAboutText(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return (
      <ReadingUnavailable
        title={museumText("museum.catalogue.about.title")}
        retryHref={museumRoutes.about}
      />
    );
  }
  const { catalogue, aboutText } = loaded;
  const layout = layoutText(aboutText.text.markdown);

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
          { label: aboutText.title, href: aboutText.href },
        ]}
      />
      <article>
        <ReadingHeader title={aboutText.title}>
          {layout.subtitle === null ? null : (
            <p
              lang="en-US"
              className="tw-m-0 tw-mt-4 tw-text-lg tw-leading-8 tw-text-iron-200 sm:tw-text-xl sm:tw-leading-9"
            >
              {plainHeading(layout.subtitle)}
            </p>
          )}
        </ReadingHeader>
        <ReadingText
          layout={layout}
          headings="document"
          sourcePath={aboutText.text.path}
          resolveLink={textLinkResolver(catalogue, aboutText.href)}
        />
        <RecordBlock proof={aboutText.proof} source={catalogue.source} />
      </article>
      <JsonLd
        data={articleJsonLd({
          headline: aboutText.title,
          path: aboutText.href,
          description: aboutTextDescription(aboutText),
          published: aboutText.text.published,
        })}
      />
    </ReadingPage>
  );
}
