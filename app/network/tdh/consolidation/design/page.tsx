import type { Metadata } from "next";
import { REGISTRY_V14 } from "@/components/explained/engine/tdh";
import FactValue from "@/components/explained/facts/FactValue";
import NftDelegationMoveNotice from "@/components/identity-move/NftDelegationMoveNotice";
import Mark from "@/components/explained/marks/Mark";
import { kt } from "@/components/explained/i18n";
import { chapterById, HUB_HREF } from "@/components/explained/shell/chapters";
import ExplainedShell from "@/components/explained/shell/ExplainedShell";
import HowWeKnow from "@/components/explained/shell/HowWeKnow";
import { PlaceLinks, pagePlace } from "@/components/explained/shell/place";
import { EX_LINK, EX_TEXT } from "@/components/explained/tokens";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { loadFactBook } from "@/lib/explained/feed.server";
import type { FactBook } from "@/lib/explained/facts";
import { formatCount } from "@/lib/explained/format";
import {
  resolveExplainedLocale,
  type ExplainedParams,
} from "@/lib/explained/locale.server";
import { RecordValue } from "@/components/explained/layout/RecordValue";
import { FactText } from "@/components/explained/facts/FactText";
import {
  EdRow,
  PageHead,
  Para,
  Section,
  You,
} from "@/components/explained/layout/rows";
import { rich } from "@/components/explained/rich";
import { wt } from "../copy";
import WalletsLens from "../WalletsLens";
import { HERO_LINKS, HERO_WALLETS } from "../walletPresets";
import WalletGraph from "@/components/explained/figures/WalletGraph";
import { RANDOM_LINK_GRAPHS, gateText } from "../walletFacts";
import { dt } from "./copy";
import ProtectsBox from "./ProtectsBox";

const ROUTE = "/network/tdh/consolidation/design";

/** Registrations for `n` wallets, every pair both ways: n × (n − 1). */
function registrations(wallets: number): number {
  return wallets * (wallets - 1);
}

/**
 * Shelf S3, Consolidation design (TDH-DESIGN.md §4.7): registrations pair
 * by pair, the signing-order model starting on "D signs last", what the
 * rule protects and does not, and how it was tested. Old anchors of the
 * design page land in their sections.
 */
export default async function TdhConsolidationDesignPage({
  searchParams,
}: {
  readonly searchParams: Promise<ExplainedParams>;
}) {
  const locale = await resolveExplainedLocale(await searchParams);
  const book = await loadFactBook();
  const gate = book.get<string>("rules.gateActivation");
  const max = book.get<number>("rules.maxWallets");
  const when = gateText(gate, locale);
  const chapter = chapterById("tdh");
  const shelfNo = chapter.shelf.findIndex((entry) => entry.id === "design") + 1;
  const count = (wallets: number) => (
    <FactText fact={max} locale={locale}>
      {formatCount(locale, registrations(wallets))}
    </FactText>
  );
  const sizes = Array.from({ length: max.value - 1 }, (_, index) => index + 2);
  const statKeys = [
    "explained.tdh.design.rule.statTwo",
    "explained.tdh.design.rule.statThree",
    "explained.tdh.design.rule.statFour",
  ] as const;

  return (
    <ExplainedShell
      chapter="tdh"
      page="design"
      crumbs={[
        { label: kt(locale, "explained.kit.map.hub"), href: HUB_HREF },
        {
          label: kt(locale, "explained.kit.map.chapterTitle", {
            number: chapter.number ?? "",
            title: kt(locale, "explained.kit.map.tdh"),
          }),
          href: "/network/tdh",
        },
        { label: kt(locale, "explained.kit.map.tdh.design") },
      ]}
      live={{ fact: book.maybe("page.readAt"), kind: "read" }}
      facts={book.snapshot()}
      locale={locale}
    >
      <article data-ex-article="" lang={locale}>
        <NftDelegationMoveNotice className="tw-mb-8" />
        <PageHead
          reference
          eyebrow={
            <>
              {dt(locale, "explained.tdh.design.eyebrow.shelf")}
              {" · "}
              <You>{`S${shelfNo}`}</You>
              {" · "}
              {dt(locale, "explained.tdh.design.eyebrow.kind")}
            </>
          }
          title={dt(locale, "explained.tdh.design.title")}
          titleClassName="tw-max-w-[900px] [text-wrap:balance]"
          lede={dt(locale, "explained.tdh.design.lede")}
          aside={
            // The chapter's four-wallet glyph, as beside Your wallets'
            // opening: every pair linked both ways.
            <figure className="tw-m-0">
              <div aria-hidden="true">
                <WalletGraph
                  wallets={HERO_WALLETS}
                  links={HERO_LINKS}
                  groups={[["A", "B", "C", "D"]]}
                  locale={locale}
                />
              </div>
              <figcaption className={`tw-mt-2 ${EX_TEXT.cap}`}>
                {rich(locale, "explained.tdh.wallets.heroCaption", {
                  date: (
                    <FactText fact={gate} locale={locale}>
                      {when.day}
                    </FactText>
                  ),
                })}
              </figcaption>
            </figure>
          }
        >
          {/* The lede's "cannot" carries its evidence and its limit. */}
          <div className="tw-mt-5">
            <Mark
              kind="tested"
              refText={dt(locale, "explained.tdh.design.ledeMark")}
              locale={locale}
            />
          </div>
        </PageHead>

        <Section tight>
          <span id="consolidation-rules" />
          <span id="consolidation-remove" />
          <EdRow
            no="1"
            label={dt(locale, "explained.tdh.design.rule.label")}
            wide
          >
            <h2 className={EX_TEXT.h2}>
              {dt(locale, "explained.tdh.design.rule.title")}
            </h2>
            <Para className="tw-mt-4">
              {rich(locale, "explained.tdh.design.rule.body", {
                useCase: (
                  <RecordValue
                    id="rules.consolidationUseCase"
                    source="P26 §6.1, §10: consolidation_use_case, the TDH v1.4 registry"
                    locale={locale}
                  >
                    {String(REGISTRY_V14.consolidation_use_case)}
                  </RecordValue>
                ),
                two: count(2),
                three: count(3),
                four: count(4),
              })}
            </Para>
            {/* A row of three from a small tablet up; on a phone each numeral
                keeps its caption on its own line, three short lines, not
                three tall columns. */}
            <div className="tw-mt-6 tw-grid tw-grid-cols-1 tw-gap-2.5 sm:tw-grid-cols-3 sm:tw-gap-5">
              {sizes.map((wallets, index) => {
                const key = statKeys[index];
                if (!key) return null;
                return (
                  <div
                    key={wallets}
                    className="max-sm:tw-flex max-sm:tw-items-baseline max-sm:tw-gap-3"
                  >
                    <span
                      className={`tw-block max-sm:tw-min-w-[44px] ${EX_TEXT.numL}`}
                    >
                      {count(wallets)}
                    </span>
                    <span className={`tw-block sm:tw-mt-1 ${EX_TEXT.cap}`}>
                      {rich(locale, key, {
                        date: (
                          <FactText fact={gate} locale={locale}>
                            {when.day}
                          </FactText>
                        ),
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className={`tw-m-0 tw-mt-3 ${EX_TEXT.cap}`}>
              {rich(locale, "explained.tdh.design.rule.statCap", {
                date: (
                  <FactText fact={gate} locale={locale}>
                    {when.day}
                  </FactText>
                ),
              })}
            </p>
          </EdRow>
        </Section>

        <Section tight>
          <span id="consolidation-add" />
          <span id="consolidation-order" />
          <EdRow
            no="2"
            label={dt(locale, "explained.tdh.design.order.label")}
            wide
            labelIsHeading
          >
            <WalletsLens
              locale={locale}
              // The first view differs from the hero's: D's first link,
              // and the split it makes.
              start="step1"
              label={dt(locale, "explained.tdh.design.order.lensLabel")}
              question={dt(locale, "explained.tdh.design.order.question")}
              withRule
              caption={wt(locale, "explained.tdh.wallets.lens.caption", {
                date: when.day,
              })}
              groups={[
                {
                  label: dt(locale, "explained.tdh.design.order.group"),
                  options: [
                    {
                      value: "step1",
                      label: dt(locale, "explained.tdh.design.order.first", {
                        n: "1",
                      }),
                    },
                    {
                      value: "step2",
                      label: dt(locale, "explained.tdh.design.order.second", {
                        n: "2",
                      }),
                    },
                    {
                      value: "step3",
                      label: dt(locale, "explained.tdh.design.order.third", {
                        n: "3",
                      }),
                    },
                    // The safe order in the same row, short enough that the
                    // four fit beside the rule.
                    {
                      value: "batch",
                      label: dt(locale, "explained.tdh.design.order.safe"),
                    },
                  ],
                },
              ]}
            />
          </EdRow>
        </Section>

        <Section tight>
          <span id="consolidation-why" />
          <span id="consolidation-protects" />
          <span id="consolidation-start" />
          <span id="consolidation-tested" />
          <EdRow
            no="3"
            label={dt(locale, "explained.tdh.design.protects.label")}
            wide
            labelIsHeading
          >
            <ProtectsBox
              protects={{
                label: dt(locale, "explained.tdh.design.protects.yes"),
                items: [
                  dt(locale, "explained.tdh.design.protects.outside"),
                  rich(locale, "explained.tdh.design.protects.old", {
                    date: (
                      <FactText fact={gate} locale={locale}>
                        {when.dayYear}
                      </FactText>
                    ),
                  }),
                ],
              }}
              doesNot={{
                label: dt(locale, "explained.tdh.design.protects.no"),
                items: [
                  dt(locale, "explained.tdh.design.protects.keys"),
                  dt(locale, "explained.tdh.design.protects.manager"),
                ],
              }}
            />
            {/* The mark sits on the claim it qualifies, 6529's own tests, in
                a panel of its own under the two lists. */}
            <div className="tw-mt-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-5 tw-py-[18px] md:tw-px-[22px]">
              <Mark kind="tested" locale={locale} size="sm" />
              <p className={`tw-m-0 tw-mt-2 tw-max-w-[660px] ${EX_TEXT.body}`}>
                {rich(locale, "explained.tdh.design.protects.tested", {
                  graphs: (
                    <RecordValue
                      id={RANDOM_LINK_GRAPHS.id}
                      source={RANDOM_LINK_GRAPHS.source}
                      locale={locale}
                    >
                      {formatCount(locale, RANDOM_LINK_GRAPHS.value)}
                    </RecordValue>
                  ),
                })}
              </p>
            </div>
          </EdRow>
        </Section>
        {/* Back and Next along the shelf, as on the other shelf pages. */}
        <PlaceLinks
          place={pagePlace("tdh", "design", locale)}
          locale={locale}
        />
      </article>
      <HowWeKnow
        locale={locale}
        title={dt(locale, "explained.tdh.design.title")}
        slug="tdh-consolidation-design"
        rows={howWeKnow(book, locale)}
      />
    </ExplainedShell>
  );
}

function howWeKnow(book: FactBook, locale: SupportedLocale) {
  return [
    {
      title: dt(locale, "explained.tdh.design.hwk.rule"),
      body: rich(locale, "explained.tdh.design.hwk.ruleBody", {
        head: (
          <FactValue fact={book.maybe("rules.p26Commit")} locale={locale} />
        ),
      }),
    },
    {
      title: dt(locale, "explained.tdh.design.hwk.analysis"),
      body: rich(locale, "explained.tdh.design.hwk.analysisBody", {
        // Where the candidate rules' check is recorded: the four-wallet
        // change's public tracking issue; the check's code is 6529's own.
        issue: (
          <a
            className={EX_LINK}
            href="https://github.com/6529-Collections/6529seize-frontend/issues/4214"
            target="_blank"
            rel="noopener noreferrer"
          >
            #4214
          </a>
        ),
        backend: (
          <code className="tw-font-mono">6529seize-backend ee74952</code>
        ),
      }),
    },
    {
      title: dt(locale, "explained.tdh.design.hwk.model"),
      body: dt(locale, "explained.tdh.design.hwk.modelBody"),
    },
  ];
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: dt(DEFAULT_LOCALE, "explained.tdh.design.meta.title"),
      description: dt(DEFAULT_LOCALE, "explained.tdh.design.meta.description"),
    },
    { canonicalPath: ROUTE }
  );
}
