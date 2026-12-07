import type { Metadata } from "next";
import Link from "next/link";
import WalletGraph from "@/components/explained/figures/WalletGraph";
import type { ReactNode } from "react";
import FactValue from "@/components/explained/facts/FactValue";
import NftDelegationMoveNotice from "@/components/identity-move/NftDelegationMoveNotice";
import { kt } from "@/components/explained/i18n";
import Mark from "@/components/explained/marks/Mark";
import Track from "@/components/explained/marks/Track";
import { chapterById, HUB_HREF } from "@/components/explained/shell/chapters";
import ExplainedShell from "@/components/explained/shell/ExplainedShell";
import HowWeKnow from "@/components/explained/shell/HowWeKnow";
import PrevNext from "@/components/explained/shell/PrevNext";
import { EX_BUTTON, EX_LINK, EX_TEXT } from "@/components/explained/tokens";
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
  GoLink,
  PageHead,
  pageLink,
  Para,
  Section,
  You,
} from "@/components/explained/layout/rows";
import { rich } from "@/components/explained/rich";
import { NETWORK_IDENTITY_HREF } from "@/components/delegation/safe-collecting/network-links";
import { isChainIdentityActive } from "@/lib/chain-identity/active";
import { nt, wt, type NetworkGuideKey, type WalletsKey } from "./copy";
import PairPicture from "./PairPicture";
import SignOrder from "./SignOrder";
import WalletsLens from "./WalletsLens";
import { HERO_LINKS, HERO_WALLETS } from "./walletPresets";
import {
  CONFORMANCE_SOURCE,
  RANDOM_LINK_GRAPHS,
  gateText,
  groupingVectorsPassed,
} from "./walletFacts";
import WhyPicker from "./WhyPicker";

const ROUTE = "/network/tdh/consolidation";
/** 6529.io's guided consolidation setup. */
const GUIDED_SETUP_HREF = "/safe-collecting/build-consolidation";
const DESIGN_HREF = "/network/tdh/consolidation/design";
/** A bold lead-in inside body copy. */
const B = "tw-font-semibold tw-text-iron-50";

/** Before you start: each card's title and body. */
const WALLET_BEFORE = [
  [
    "explained.tdh.wallets.before.profileTitle",
    "explained.tdh.wallets.before.profile",
  ],
  ["explained.tdh.wallets.before.keyTitle", "explained.tdh.wallets.before.key"],
  [
    "explained.tdh.wallets.before.votesTitle",
    "explained.tdh.wallets.before.votes",
  ],
  [
    "explained.tdh.wallets.before.managerTitle",
    "explained.tdh.wallets.before.manager",
  ],
] as const;

/** Questions: each question and its answer. */
const WALLET_FAQ = [
  ["explained.tdh.wallets.faq.roundQ", "explained.tdh.wallets.faq.roundA"],
  ["explained.tdh.wallets.faq.oldQ", "explained.tdh.wallets.faq.oldA"],
  ["explained.tdh.wallets.faq.laterQ", "explained.tdh.wallets.faq.laterA"],
  ["explained.tdh.wallets.faq.whenQ", "explained.tdh.wallets.faq.whenA"],
  ["explained.tdh.wallets.faq.expireQ", "explained.tdh.wallets.faq.expireA"],
  [
    "explained.tdh.wallets.faq.validatorsQ",
    "explained.tdh.wallets.faq.validatorsA",
  ],
] as const;

/*
 * On the 6529 Network a wallet joins or leaves an identity: the steps, ways
 * to change it later, cautions and five questions of the 6529 Network guide
 * copy (safeCollectingNetwork.guide; the titles it keeps with the guide's
 * own copy are explained.tdh.wallets.net).
 */
const NETWORK_STEPS = [
  [
    "safeCollectingNetwork.guide.steps.list.title",
    "safeCollectingNetwork.guide.steps.list.body",
  ],
  [
    "safeCollectingNetwork.guide.steps.sign.title",
    "safeCollectingNetwork.guide.steps.sign.body",
  ],
  [
    "explained.tdh.wallets.net.doneTitle",
    "safeCollectingNetwork.guide.steps.done.body",
  ],
] as const;

const NETWORK_CHANGES = [
  "safeCollectingNetwork.guide.change.add",
  "safeCollectingNetwork.guide.change.remove",
  "safeCollectingNetwork.guide.change.lost",
] as const;

const NETWORK_BEFORE = [
  "safeCollectingNetwork.guide.before.keys",
  "safeCollectingNetwork.guide.before.merge",
  "safeCollectingNetwork.guide.before.public",
] as const;

const NETWORK_FAQ: ReadonlyArray<
  readonly [WalletsKey, WalletsKey | NetworkGuideKey]
> = [
  [
    "explained.tdh.wallets.net.costQ",
    "safeCollectingNetwork.guide.faq.cost.body",
  ],
  ["explained.tdh.wallets.net.moveQ", "explained.tdh.wallets.net.moveA"],
  [
    "explained.tdh.wallets.net.friendQ",
    "safeCollectingNetwork.guide.faq.friend.body",
  ],
  [
    "explained.tdh.wallets.net.seeQ",
    "safeCollectingNetwork.guide.faq.see.body",
  ],
  [
    "explained.tdh.wallets.net.expiryQ",
    "safeCollectingNetwork.guide.faq.expiry.body",
  ],
];

const isWalletsKey = (key: WalletsKey | NetworkGuideKey): key is WalletsKey =>
  key.startsWith("explained.tdh.wallets.");

/**
 * 2 Your wallets (TDH-DESIGN.md §4.3): why a number changed, first; the
 * four-wallet rule (D136) with its model; the safe way to add a fourth
 * wallet; what to know before starting; questions. Old anchors of the
 * consolidation guide land in their sections.
 */

export default async function TdhYourWalletsPage({
  searchParams,
}: {
  readonly searchParams: Promise<ExplainedParams>;
}) {
  const locale = await resolveExplainedLocale(await searchParams);
  // Once identities live on the 6529 Network, a wallet joins an identity
  // there: the buttons, the steps, the cautions and the questions switch to
  // the 6529 Network guide copy (safeCollectingNetwork.guide).
  const network = isChainIdentityActive();
  const setup = network ? (
    <Link className={EX_BUTTON.cta} href={NETWORK_IDENTITY_HREF}>
      {nt(locale, "safeCollectingNetwork.guide.cta")}
    </Link>
  ) : (
    <Link className={EX_BUTTON.cta} href={GUIDED_SETUP_HREF}>
      {wt(locale, "explained.tdh.wallets.setup")}
    </Link>
  );
  const book = await loadFactBook();
  const gate = book.get<string>("rules.gateActivation");
  const when = gateText(gate, locale);
  const chapter = chapterById("tdh");
  const n = (id: string) =>
    [...chapter.read, ...chapter.check].find((entry) => entry.id === id)?.n;
  const day = (text: string) => (
    <FactText fact={gate} locale={locale}>
      {text}
    </FactText>
  );

  // Each answer is an element in a prop of the client picker, so its parts
  // arrive there as a list: each carries its own key.
  // A server component of its own: the client picker receives each answer
  // already rendered, not elements to reconcile.
  const answer = (verdict: WalletsKey, body: ReactNode, extra?: ReactNode) => (
    <WhyAnswer verdict={wt(locale, verdict)} body={body} extra={extra} />
  );

  // Why did my number change: each cause and its answer.
  const why = [
    {
      key: "moved",
      label: wt(locale, "explained.tdh.wallets.why.moved"),
      answer: answer(
        "explained.tdh.wallets.why.movedVerdict",
        // Two cases, the one that loses days first: a reader who saw a big
        // drop finds its cause, and its common cause drawn, before the
        // harmless case.
        <>
          <b className={B}>
            {wt(locale, "explained.tdh.wallets.why.movedApartLead")}
          </b>{" "}
          {wt(locale, "explained.tdh.wallets.why.movedApart")}
        </>,
        <div>
          {[
            // The colon's answer first, as the picture's legend, then the
            // picture it describes.
            <p key="caption" className={`tw-m-0 tw-mt-2 ${EX_TEXT.claim}`}>
              {wt(locale, "explained.tdh.wallets.why.movedCaption")}
            </p>,
            <div key="picture" className="tw-mt-3">
              <PairPicture locale={locale} />
            </div>,
            <p key="linked" className={`${EX_TEXT.body} tw-m-0 tw-mt-4`}>
              <b className={B}>
                {wt(locale, "explained.tdh.wallets.why.movedLinkedLead")}
              </b>{" "}
              {wt(locale, "explained.tdh.wallets.why.movedBody")}
            </p>,
          ]}
        </div>
      ),
    },
    {
      key: "added",
      label: wt(locale, "explained.tdh.wallets.why.added"),
      answer: answer(
        "explained.tdh.wallets.why.addedVerdict",
        rich(locale, "explained.tdh.wallets.why.addedBody", {
          how: (
            <a className={EX_LINK} href="#add">
              {wt(locale, "explained.tdh.wallets.why.addedHow")}
            </a>
          ),
        })
      ),
    },
    {
      key: "sold",
      label: wt(locale, "explained.tdh.wallets.why.sold"),
      answer: answer(
        "explained.tdh.wallets.why.soldVerdict",
        wt(locale, "explained.tdh.wallets.why.soldBody")
      ),
    },
    {
      key: "unlinked",
      label: wt(locale, "explained.tdh.wallets.why.unlinked"),
      answer: answer(
        "explained.tdh.wallets.why.unlinkedVerdict",
        wt(locale, "explained.tdh.wallets.why.unlinkedBody")
      ),
    },
    {
      key: "newcard",
      label: wt(locale, "explained.tdh.wallets.why.newcard"),
      answer: answer(
        "explained.tdh.wallets.why.newcardVerdict",
        wt(locale, "explained.tdh.wallets.why.newcardBody")
      ),
    },
  ];

  // On the 6529 Network a wallet joins with two signatures, so adding one
  // splits nothing: the cause "I added a wallet", which says to sign with the
  // new wallet last, is left out there.
  const causes = network ? why.filter(({ key }) => key !== "added") : why;

  // Before you start: titled cards, or the guide copy's three cautions for
  // the 6529 Network, where no profiles merge and no links are signed.
  const before: ReadonlyArray<{
    key: string;
    title: string | null;
    body: string;
  }> = network
    ? NETWORK_BEFORE.map((key) => ({
        key,
        title: null,
        body: nt(locale, key),
      }))
    : WALLET_BEFORE.map(([title, body]) => ({
        key: title,
        title: wt(locale, title),
        body: wt(locale, body),
      }));

  // Questions: this page's six, or the guide copy's five for the 6529 Network.
  const faq: ReadonlyArray<{
    key: string;
    question: ReactNode;
    answer: string;
  }> = network
    ? NETWORK_FAQ.map(([question, answerKey]) => ({
        key: question,
        question: wt(locale, question),
        answer: isWalletsKey(answerKey)
          ? wt(locale, answerKey)
          : nt(locale, answerKey),
      }))
    : WALLET_FAQ.map(([question, answerKey]) => ({
        key: question,
        question:
          question === "explained.tdh.wallets.faq.oldQ"
            ? rich(locale, question, { date: day(when.day) })
            : wt(locale, question),
        answer: wt(locale, answerKey),
      }));

  return (
    <ExplainedShell
      chapter="tdh"
      page="wallets"
      crumbs={[
        { label: kt(locale, "explained.kit.map.hub"), href: HUB_HREF },
        {
          label: kt(locale, "explained.kit.map.chapterTitle", {
            number: chapter.number ?? "",
            title: kt(locale, "explained.kit.map.tdh"),
          }),
          href: "/network/tdh",
        },
        { label: kt(locale, "explained.kit.map.tdh.wallets") },
      ]}
      live={{ fact: book.maybe("page.readAt"), kind: "read" }}
      facts={book.snapshot()}
      locale={locale}
    >
      <article data-ex-article="" lang={locale}>
        <span id="consolidation-status" />
        <span id="consolidation-benefits" />
        <NftDelegationMoveNotice className="tw-mb-8" />
        <PageHead
          eyebrow={
            <>
              {wt(locale, "explained.tdh.wallets.eyebrow.chapter")}{" "}
              <span>{chapter.number}</span>
              {" · "}
              <You>{n("wallets")}</You>{" "}
              {kt(locale, "explained.kit.map.tdh.wallets")}
            </>
          }
          title={wt(locale, "explained.tdh.wallets.title")}
          titleClassName="tw-max-w-[940px]"
          aside={
            <figure className="tw-m-0">
              <div aria-hidden="true">
                <WalletGraph
                  wallets={HERO_WALLETS}
                  links={HERO_LINKS}
                  groups={[["A", "B", "C", "D"]]}
                  locale={locale}
                />
              </div>
              {/* The two line colours, keyed where they are first drawn.
                  On the 6529 Network no links are signed: the guide copy's
                  caption instead. */}
              <figcaption className={`tw-mt-2 ${EX_TEXT.cap}`}>
                {network
                  ? nt(locale, "safeCollectingNetwork.guide.figure.label")
                  : rich(locale, "explained.tdh.wallets.heroCaption", {
                      date: day(when.day),
                    })}
              </figcaption>
            </figure>
          }
          lede={
            network
              ? nt(locale, "safeCollectingNetwork.guide.limit")
              : rich(locale, "explained.tdh.wallets.lede", {
                  date: day(when.long),
                })
          }
        >
          {/* The link rule's marks: decided, and live since its start date.
              On the 6529 Network wallets join an identity instead. */}
          {network ? null : (
            <div className="tw-mt-6 tw-flex tw-flex-wrap tw-items-center tw-gap-x-[18px] tw-gap-y-1.5">
              <Mark kind="decided" refText="D136" locale={locale} />
              <FactText fact={gate} locale={locale}>
                <Track
                  maturity="live"
                  label={wt(locale, "explained.tdh.wallets.liveOn")}
                  refText={wt(locale, "explained.tdh.wallets.since", {
                    date: when.day,
                  })}
                  locale={locale}
                />
              </FactText>
            </div>
          )}
          {/* On a phone the three are one column of equal buttons. */}
          <div className="tw-mt-6 tw-grid tw-grid-cols-1 tw-gap-2.5 sm:tw-flex sm:tw-flex-wrap md:tw-mt-[30px] max-sm:[&>*]:tw-justify-center">
            {setup}
            <Link className={EX_BUTTON.secondary} href="/network/tdh#explain">
              {wt(locale, "explained.tdh.wallets.explain")}
            </Link>
            {/* The steps a collector adding a wallet comes for, one jump away. */}
            <a className={EX_BUTTON.secondary} href="#add">
              {wt(
                locale,
                network
                  ? "explained.tdh.wallets.net.stepsTitle"
                  : "explained.tdh.wallets.add.label"
              )}
            </a>
          </div>
          {/* The one consequence that cannot be undone, beside the button.
              On the 6529 Network no profiles merge, so there is none. */}
          {network ? null : (
            <p className={`tw-m-0 tw-mt-3 ${EX_TEXT.cap}`} data-setup-warn="">
              {rich(locale, "explained.tdh.wallets.setupWarn", {
                before: (
                  <a className={EX_LINK} href="#before">
                    {wt(locale, "explained.tdh.wallets.before.label")}
                  </a>
                ),
              })}
            </p>
          )}
        </PageHead>

        <Section id="why" afterHero>
          <span id="consolidation-change" />
          <span id="consolidation-wallets" />
          <EdRow
            no="01"
            label={wt(locale, "explained.tdh.wallets.why.label")}
            wide
          >
            <h2 className={EX_TEXT.h2}>
              {wt(locale, "explained.tdh.wallets.why.title")}
            </h2>
          </EdRow>
          <EdRow wide labelOnPhone={false} className="tw-mt-6">
            <WhyPicker
              label={wt(locale, "explained.tdh.wallets.why.group")}
              options={causes.map(({ key, label }) => ({ key, label }))}
              answers={Object.fromEntries(
                causes.map((option) => [option.key, option.answer])
              )}
              footer={
                <p className="tw-m-0 tw-mt-4 tw-text-[15px] tw-leading-6 tw-text-iron-300">
                  {wt(locale, "explained.tdh.wallets.why.explain")}{" "}
                  <Link className={EX_LINK} href="/network/tdh#explain">
                    {wt(locale, "explained.tdh.wallets.why.open")}
                  </Link>
                </p>
              }
            />
          </EdRow>
        </Section>

        <Section id="four">
          {/* The same header as 01 and 03: number and label in the gutter,
              the heading beside them. */}
          <EdRow
            no="02"
            label={wt(locale, "explained.tdh.wallets.rule.label")}
            wide
          >
            <h2 className={EX_TEXT.h2}>
              {wt(locale, "explained.tdh.wallets.rule.title")}
            </h2>
            <Para className="tw-mt-4">
              {rich(locale, "explained.tdh.wallets.rule.body", {
                gate: day(when.full),
              })}
            </Para>
          </EdRow>
          <div className="tw-mt-12">
            <WalletsLens
              locale={locale}
              start="missing"
              label={wt(locale, "explained.tdh.wallets.lens.label")}
              question={wt(locale, "explained.tdh.wallets.lens.question")}
              withRule
              caption={wt(locale, "explained.tdh.wallets.lens.caption", {
                date: when.day,
              })}
              groups={[
                {
                  label: wt(locale, "explained.tdh.wallets.lens.cases"),
                  options: [
                    {
                      value: "three",
                      label: wt(locale, "explained.tdh.wallets.lens.three"),
                    },
                    {
                      value: "missing",
                      label: wt(locale, "explained.tdh.wallets.lens.missing"),
                    },
                    {
                      value: "oldfour",
                      label: wt(locale, "explained.tdh.wallets.lens.oldfour", {
                        date: when.day,
                      }),
                    },
                  ],
                },
                {
                  label: wt(locale, "explained.tdh.wallets.lens.adding"),
                  lead: wt(locale, "explained.tdh.wallets.lens.addD"),
                  options: [
                    {
                      value: "step1",
                      label: wt(locale, "explained.tdh.wallets.lens.step1", {
                        n: "1",
                        step: "D–A",
                      }),
                    },
                    {
                      value: "step2",
                      label: wt(locale, "explained.tdh.wallets.lens.then", {
                        n: "2",
                        step: "D–B",
                      }),
                    },
                    {
                      value: "step3",
                      label: wt(locale, "explained.tdh.wallets.lens.then", {
                        n: "3",
                        step: "D–C",
                      }),
                    },
                    {
                      value: "batch",
                      label: wt(locale, "explained.tdh.wallets.lens.batch"),
                    },
                  ],
                },
              ]}
            />
          </div>
        </Section>

        <Section id="add">
          <span id="consolidation-steps" />
          {network ? (
            <NetworkSteps locale={locale} setup={setup} />
          ) : (
            <EdRow
              no="03"
              label={wt(locale, "explained.tdh.wallets.add.label")}
              wide
            >
              <h2 className={EX_TEXT.h2}>
                {wt(locale, "explained.tdh.wallets.add.title")}
              </h2>
              <ol className="tw-m-0 tw-mt-6 tw-grid tw-max-w-[760px] tw-list-none tw-gap-4 tw-p-0">
                {(
                  [
                    [
                      "explained.tdh.wallets.add.oneLead",
                      "explained.tdh.wallets.add.one",
                    ],
                    [
                      "explained.tdh.wallets.add.twoLead",
                      "explained.tdh.wallets.add.two",
                    ],
                  ] as const
                ).map(([lead, rest], index) => (
                  <li
                    key={lead}
                    className="tw-relative tw-pl-[42px] md:tw-pl-[46px]"
                  >
                    <span
                      className="tw-absolute tw-left-0 tw-top-0 tw-grid tw-size-[30px] tw-place-items-center tw-rounded-full tw-border-[1.5px] tw-border-solid tw-border-primary-400 tw-text-sm tw-font-bold tw-text-primary-300"
                      aria-hidden="true"
                    >
                      {index + 1}
                    </span>
                    <p className={`tw-m-0 ${EX_TEXT.body}`}>
                      <b className={B}>{wt(locale, lead)}</b> {wt(locale, rest)}
                    </p>
                  </li>
                ))}
              </ol>
              <SignOrder locale={locale} />
              <dl className="tw-m-0 tw-mt-8 tw-grid tw-grid-cols-1 tw-border-0 tw-border-t tw-border-solid tw-border-iron-700 tw-text-base tw-leading-[26px] md:tw-grid-cols-[max-content_minmax(0,1fr)] md:tw-text-[18px] md:tw-leading-[29px]">
                {(
                  [
                    [
                      "explained.tdh.wallets.add.costLabel",
                      wt(locale, "explained.tdh.wallets.add.cost"),
                    ],
                    [
                      "explained.tdh.wallets.add.resignLabel",
                      rich(locale, "explained.tdh.wallets.add.resign", {
                        date: day(when.dayYear),
                      }),
                    ],
                    [
                      "explained.tdh.wallets.add.avoidLabel",
                      wt(locale, "explained.tdh.wallets.add.avoid"),
                    ],
                  ] as const
                ).map(([term, text]) => (
                  <div key={term} className="tw-contents">
                    <dt className="tw-m-0 tw-pt-3 tw-text-iron-400 md:tw-border-0 md:tw-border-b md:tw-border-solid md:tw-border-iron-900 md:tw-py-3 md:tw-pr-7">
                      {wt(locale, term)}
                    </dt>
                    <dd className="tw-m-0 tw-border-0 tw-border-b tw-border-solid tw-border-iron-900 tw-pb-3 tw-pt-0.5 md:tw-py-3">
                      <p className="tw-m-0 tw-max-w-[760px] tw-text-base tw-leading-[26px] tw-text-iron-50 md:tw-text-[18px] md:tw-leading-[29px]">
                        {text}
                      </p>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="tw-m-0 tw-mt-6 tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
                <Link className={EX_BUTTON.cta} href={GUIDED_SETUP_HREF}>
                  {wt(locale, "explained.tdh.wallets.setup")}
                </Link>
                <span className="tw-text-[15px] tw-leading-6 tw-text-iron-400">
                  {rich(locale, "explained.tdh.wallets.add.setupNote", {
                    before: (
                      <a className={EX_LINK} href="#before">
                        {wt(locale, "explained.tdh.wallets.before.label")}
                      </a>
                    ),
                  })}
                </span>
              </p>
            </EdRow>
          )}
        </Section>

        <Section id="before">
          <span id="consolidation-before" />
          <EdRow
            no="04"
            label={wt(locale, "explained.tdh.wallets.before.label")}
            wide
            labelIsHeading
          >
            <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-2 md:tw-gap-5">
              {before.map(({ key, title, body }) => (
                <div
                  key={key}
                  className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-px-[22px] tw-py-5"
                >
                  {title === null ? null : (
                    <h3
                      className={`${EX_TEXT.h4} md:tw-text-[20px] md:tw-leading-7`}
                    >
                      {title}
                    </h3>
                  )}
                  {/* Card bodies, answers and the FAQ all read at body
                      size, one size for the page's text. */}
                  <p
                    className={
                      title === null
                        ? `${EX_TEXT.body} tw-m-0`
                        : `${EX_TEXT.body} tw-m-0 tw-mt-2`
                    }
                  >
                    {body}
                  </p>
                </div>
              ))}
            </div>
          </EdRow>
        </Section>

        <Section id="faq">
          <span id="consolidation-faq" />
          <span id="consolidation-under" />
          <EdRow
            no="05"
            label={wt(locale, "explained.tdh.wallets.faq.label")}
            wide
            labelIsHeading
          >
            {faq.map(({ key, question, answer: text }, index) => (
              <details
                key={key}
                // The two commonest collector questions, the one D136
                // raised among them; on the 6529 Network, cost and moving.
                open={index < 2}
                className="tw-group tw-border-0 tw-border-t tw-border-solid tw-border-iron-900"
              >
                <summary className="tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-justify-between tw-gap-3 tw-py-4 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50 [&::-webkit-details-marker]:tw-hidden">
                  <span>{question}</span>
                  <span
                    className="tw-flex-none tw-font-medium tw-text-iron-400 group-open:tw-hidden"
                    aria-hidden="true"
                  >
                    +
                  </span>
                  <span
                    className="tw-hidden tw-flex-none tw-font-medium tw-text-iron-400 group-open:tw-inline"
                    aria-hidden="true"
                  >
                    –
                  </span>
                </summary>
                <p
                  className={`${EX_TEXT.body} tw-m-0 tw-hidden tw-max-w-[600px] tw-pb-4 group-open:tw-block`}
                >
                  {text}
                </p>
              </details>
            ))}
            <p className="tw-m-0 tw-mt-6">
              <GoLink href={DESIGN_HREF}>
                {wt(locale, "explained.tdh.wallets.faq.under")}
              </GoLink>
            </p>
          </EdRow>
        </Section>

        <PrevNext
          locale={locale}
          prev={pageLink(
            "/network/tdh/how-it-works",
            kt(locale, "explained.kit.map.tdh.how"),
            n("how")
          )}
          next={pageLink(
            "/network/tdh/verification",
            kt(locale, "explained.kit.map.tdh.check"),
            n("check")
          )}
        />
      </article>
      <HowWeKnow
        locale={locale}
        title={wt(locale, "explained.tdh.wallets.title")}
        slug="tdh-your-wallets"
        rows={howWeKnow(book, locale)}
      />
    </ExplainedShell>
  );
}

function howWeKnow(book: FactBook, locale: SupportedLocale) {
  return [
    {
      title: wt(locale, "explained.tdh.wallets.hwk.rule"),
      body: rich(locale, "explained.tdh.wallets.hwk.ruleBody", {
        head: (
          <>
            6529chain{" "}
            <FactValue fact={book.maybe("rules.p26Commit")} locale={locale} />
          </>
        ),
        graphs: (
          <RecordValue
            id={RANDOM_LINK_GRAPHS.id}
            source={RANDOM_LINK_GRAPHS.source}
            locale={locale}
          >
            {formatCount(locale, RANDOM_LINK_GRAPHS.value)}
          </RecordValue>
        ),
      }),
    },
    {
      title: wt(locale, "explained.tdh.wallets.hwk.model"),
      body: rich(locale, "explained.tdh.wallets.hwk.modelBody", {
        pass: (
          <RecordValue
            id="engine.conformance.grouping"
            source={CONFORMANCE_SOURCE}
            locale={locale}
          >
            {formatCount(locale, groupingVectorsPassed())}
          </RecordValue>
        ),
      }),
    },
    {
      title: wt(locale, "explained.tdh.wallets.hwk.setup"),
      body: wt(locale, "explained.tdh.wallets.hwk.setupBody"),
    },
  ];
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: wt(DEFAULT_LOCALE, "explained.tdh.wallets.meta.title"),
      description: wt(DEFAULT_LOCALE, "explained.tdh.wallets.meta.description"),
    },
    { canonicalPath: ROUTE }
  );
}

/** One answer of Why did my number change: its verdict, its body, a figure. */
function WhyAnswer({
  verdict,
  body,
  extra,
}: {
  readonly verdict: string;
  readonly body: ReactNode;
  readonly extra?: ReactNode;
}) {
  return (
    <div>
      <p className="tw-m-0 tw-text-[22px] tw-font-semibold tw-leading-7 tw-tracking-[-0.015em] tw-text-iron-50 md:tw-text-[26px] md:tw-leading-8">
        {verdict}
      </p>
      <p className={`${EX_TEXT.body} tw-m-0 tw-mt-3`}>{body}</p>
      {extra}
    </div>
  );
}

/**
 * 03 on the 6529 Network: each wallet joins the identity with two signatures,
 * one wallet at a time, and the ways to change it later; then the button to
 * the identity page.
 */
function NetworkSteps({
  locale,
  setup,
}: {
  readonly locale: SupportedLocale;
  readonly setup: ReactNode;
}) {
  const text = (key: WalletsKey | NetworkGuideKey) =>
    isWalletsKey(key) ? wt(locale, key) : nt(locale, key);
  return (
    <EdRow
      no="03"
      label={wt(locale, "explained.tdh.wallets.net.stepsTitle")}
      wide
      labelIsHeading
    >
      <Para>{nt(locale, "safeCollectingNetwork.guide.steps.description")}</Para>
      <ol className="tw-m-0 tw-mt-6 tw-grid tw-max-w-[760px] tw-list-none tw-gap-4 tw-p-0">
        {NETWORK_STEPS.map(([title, body], index) => (
          <li key={title} className="tw-relative tw-pl-[42px] md:tw-pl-[46px]">
            <span
              className="tw-absolute tw-left-0 tw-top-0 tw-grid tw-size-[30px] tw-place-items-center tw-rounded-full tw-border-[1.5px] tw-border-solid tw-border-primary-400 tw-text-sm tw-font-bold tw-text-primary-300"
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <p className={`tw-m-0 ${EX_TEXT.body}`}>
              <b className={B}>{text(title)}</b> {text(body)}
            </p>
          </li>
        ))}
      </ol>
      <p className={`tw-m-0 tw-mt-6 tw-max-w-[760px] ${EX_TEXT.body}`}>
        {nt(locale, "safeCollectingNetwork.guide.steps.order")}
      </p>
      <h3 className={`${EX_TEXT.h4} tw-mt-8`}>
        {wt(locale, "explained.tdh.wallets.net.changeTitle")}
      </h3>
      <ul className="tw-m-0 tw-mt-3 tw-grid tw-max-w-[760px] tw-list-disc tw-gap-2 tw-pl-5 marker:tw-text-iron-500">
        {NETWORK_CHANGES.map((key) => (
          <li key={key} className={EX_TEXT.body}>
            {nt(locale, key)}
          </li>
        ))}
      </ul>
      <p className="tw-m-0 tw-mt-6">{setup}</p>
    </EdRow>
  );
}
