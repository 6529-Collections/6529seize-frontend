import {
  museumDay,
  museumText,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { Catalogue, CataloguePolicy } from "@/lib/museum/catalogue/types";
import { articleJsonLd } from "../../_reading/articleJsonLd";
import { findBySegment } from "../../_reading/params";
import {
  ReadingHeader,
  ReadingPage,
  ReadingUnavailable,
  RecordBlock,
  RichMessage,
} from "../../_reading/ReadingParts";
import { layoutText, ReadingText } from "../../_reading/ReadingText";
import { textLinkResolver } from "../../_reading/textLinks";
import {
  policyAdoption,
  policyDescription,
  type PolicyAdoption,
} from "../policyFacts";

const locale = DEFAULT_LOCALE;

interface PolicyPageProps {
  readonly params: Promise<{ slug: string }>;
}

type Loaded =
  | {
      readonly status: "ready";
      readonly catalogue: Catalogue;
      readonly policy: CataloguePolicy;
    }
  | { readonly status: "unavailable" }
  | { readonly status: "missing" };

async function loadPolicy(params: PolicyPageProps["params"]): Promise<Loaded> {
  const { slug } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return { status: "unavailable" };
  const policy = findBySegment(slug, (value) =>
    state.catalogue.policyBySlug(value)
  );
  return policy === null
    ? { status: "missing" }
    : { status: "ready", catalogue: state.catalogue, policy };
}

export async function generateMetadata({
  params,
}: PolicyPageProps): Promise<Metadata> {
  await connection();
  const loaded = await loadPolicy(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.decisions.title"),
      description: t(locale, "museum.catalogue.decisions.description"),
      path: museumRoutes.decisions,
      robots: { index: false },
    });
  }
  const { catalogue, policy } = loaded;
  return museumMetadata({
    title: policy.title,
    description: policyDescription(
      policy,
      policyAdoption(policy, catalogue.decisions)
    ),
    path: policy.href,
  });
}

/** "Adopted by {decision} on {date}." */
function AdoptionLine({ adoption }: Readonly<{ adoption: PolicyAdoption }>) {
  const date = museumDay(adoption.date);
  const decision = (
    <Link href={adoption.decision.href} prefetch={false} className={TEXT_LINK}>
      {adoption.decision.label}
    </Link>
  );
  return (
    <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-100">
      {date === null ? (
        <RichMessage
          messageKey="museum.catalogue.policy.adoptedNoDate"
          params={{ decision }}
        />
      ) : (
        <RichMessage
          messageKey="museum.catalogue.policy.adopted"
          params={{
            decision,
            date: <time dateTime={adoption.date ?? ""}>{date}</time>,
          }}
        />
      )}
    </p>
  );
}

export default async function PolicyPage({ params }: PolicyPageProps) {
  await connection();
  const loaded = await loadPolicy(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return (
      <ReadingUnavailable
        title={museumText("museum.catalogue.decisions.title")}
        retryHref={museumRoutes.decisions}
      />
    );
  }
  const { catalogue, policy } = loaded;
  const adoption = policyAdoption(policy, catalogue.decisions);
  const layout = layoutText(policy.text.markdown);

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.decisions.title",
            href: museumRoutes.decisions,
          },
          { label: policy.title, href: policy.href },
        ]}
      />
      <article>
        <ReadingHeader
          eyebrow={museumText("museum.catalogue.policy.eyebrow")}
          title={policy.title}
        >
          {adoption === null ? null : <AdoptionLine adoption={adoption} />}
        </ReadingHeader>
        <ReadingText
          layout={layout}
          headings="document"
          subtitle
          sourcePath={policy.text.path}
          resolveLink={textLinkResolver(catalogue, policy.href)}
        />
        <RecordBlock proof={policy.proof} source={catalogue.source} />
      </article>
      <JsonLd
        data={articleJsonLd({
          headline: policy.title,
          path: policy.href,
          description: policyDescription(policy, adoption),
          published: policy.text.published ?? adoption?.date ?? null,
        })}
      />
    </ReadingPage>
  );
}
