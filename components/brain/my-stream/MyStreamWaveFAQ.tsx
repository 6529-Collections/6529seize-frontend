"use client";

import "@/i18n/namespaces/wave-results-panel";
import UtcScheduleTime from "@/components/utils/time/UtcScheduleTime";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  getCheckpointUtcTime,
  MEMES_CHECKPOINT_UTC_WEEKDAYS,
} from "@/helpers/waves/memes-checkpoint.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { formatInteger, formatList } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import { MyStreamWaveTab } from "@/types/waves.types";
import {
  ArrowUpTrayIcon,
  ArrowTopRightOnSquareIcon,
  ArrowTrendingUpIcon,
  ChartBarIcon,
  CheckIcon,
  FlagIcon,
  InformationCircleIcon,
  NoSymbolIcon,
  SparklesIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useReducedMotion } from "framer-motion";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useContentTab } from "../ContentTabContext";
import { useLayout } from "./layout/LayoutContext";
import MyStreamWaveFAQAccordionItem from "./MyStreamWaveFAQAccordionItem";
import type { WaveFaqSection } from "./MyStreamWaveFAQAccordionItem";

interface MyStreamWaveFAQProps {
  readonly wave: ApiWave;
}

type FaqSectionId =
  | "intro"
  | "goals"
  | "not-goals"
  | "voting"
  | "submission"
  | "tdh"
  | "minting";

interface QaItem {
  readonly question: string;
  readonly answer: ReactNode;
}

interface IconListItem {
  readonly key: string;
  readonly type: "check" | "cross";
  readonly content: ReactNode;
}

interface TimelinePhase {
  readonly label: string;
  readonly time: string;
  readonly timeClassName: string;
  readonly dotClassName: string;
  readonly description: string;
}

const DEFAULT_OPEN_SECTION_ID: FaqSectionId = "intro";

const LINKS = {
  artistBrief:
    "https://docs.google.com/presentation/d/1Aejko31qFkAIyu-Qc3Ao9tHQGbbaFCIcqrBj_kZzo_M/edit#slide=id.p1",
  nominationWave: "https://6529.io/waves/0ecb95d0-d8f2-48e8-8137-bfa71ee8593c",
  faqWave: "https://6529.io/waves/e2dae377-d27d-4a69-8b77-38d88fad4d01",
  tdhTheory: "https://x.com/punk6529/status/1906753171751412006",
  tdhFormula: "https://6529.io/network/tdh",
  subscriptions: "https://6529.io/about/subscriptions",
} as const;

const CONTAINER_CLASS_NAME =
  "tw-w-full tw-flex tw-flex-col tw-pt-[13px] tw-overflow-y-auto tw-no-scrollbar lg:tw-scrollbar-thin tw-scrollbar-thumb-iron-500 tw-scrollbar-track-iron-800 desktop-hover:hover:tw-scrollbar-thumb-iron-300 tw-h-full";

const FAQ_PANEL_ANIMATION_SECONDS = 0.32;

const FAQ_SCROLL_ALIGNMENT_DELAY_MS = FAQ_PANEL_ANIMATION_SECONDS * 1000 + 40;

function getIntroAnswers(locale: SupportedLocale): readonly QaItem[] {
  return [
    {
      question: t(locale, "waves.resultsPanel.faq.purposeQuestion"),
      answer: t(locale, "waves.resultsPanel.faq.purposeAnswer"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.votersQuestion"),
      answer: t(locale, "waves.resultsPanel.faq.votersAnswer"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.votingPowerQuestion"),
      answer: "TDH",
    },
    {
      question: t(locale, "waves.resultsPanel.faq.moreQuestion"),
      answer: t(locale, "waves.resultsPanel.faq.moreAnswer"),
    },
  ];
}

function getExcellenceTypes(locale: SupportedLocale) {
  return [
    t(locale, "waves.resultsPanel.faq.artistic"),
    t(locale, "waves.resultsPanel.faq.memetic"),
    t(locale, "waves.resultsPanel.faq.story"),
    t(locale, "waves.resultsPanel.faq.several"),
  ] as const;
}

function getNonGoals(locale: SupportedLocale): readonly IconListItem[] {
  return [
    {
      key: "vandalize",
      type: "cross",
      content: t(locale, "waves.resultsPanel.faq.vandalize"),
    },
    {
      key: "sandbox",
      type: "cross",
      content: t(locale, "waves.resultsPanel.faq.sandbox"),
    },
    {
      key: "thirty-years",
      type: "check",
      content: tRich(locale, "waves.resultsPanel.faq.timeTest", {
        question: (
          <span key="question" className="tw-italic">
            {t(locale, "waves.resultsPanel.faq.longTermQuestion")}
          </span>
        ),
      }),
    },
    {
      key: "weird-excellent",
      type: "check",
      content: t(locale, "waves.resultsPanel.faq.weirdExcellent"),
    },
    {
      key: "weird-casual",
      type: "cross",
      content: t(locale, "waves.resultsPanel.faq.weirdCasual"),
    },
  ];
}

function getVotingPhases(locale: SupportedLocale): readonly TimelinePhase[] {
  return [
    {
      label: t(locale, "waves.resultsPanel.faq.prePhase"),
      time: t(locale, "waves.resultsPanel.faq.preTime"),
      timeClassName: "tw-text-iron-500",
      dotClassName: "tw-border-iron-500",
      description: t(locale, "waves.resultsPanel.faq.preDescription"),
    },
    {
      label: t(locale, "waves.resultsPanel.faq.votingPhase"),
      time: t(locale, "waves.resultsPanel.faq.votingTime"),
      timeClassName: "tw-text-primary-300",
      dotClassName:
        "tw-border-primary-400 tw-shadow-[0_0_10px_rgba(59,130,246,0.35)]",
      description: t(locale, "waves.resultsPanel.faq.votingDescription"),
    },
    {
      label: t(locale, "waves.resultsPanel.faq.selectionPhase"),
      time: t(locale, "waves.resultsPanel.faq.selectionTime"),
      timeClassName: "tw-text-emerald-400",
      dotClassName:
        "tw-border-emerald-400 tw-shadow-[0_0_10px_rgba(16,185,129,0.35)]",
      description: t(locale, "waves.resultsPanel.faq.selectionDescription"),
    },
  ];
}

function getVotingAnswers(locale: SupportedLocale): readonly QaItem[] {
  return [
    {
      question: t(locale, "waves.resultsPanel.faq.changeVoteQuestion"),
      answer: t(locale, "common.yes"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.moreThanOneQuestion"),
      answer: t(locale, "common.yes"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.maximumQuestion"),
      answer: t(locale, "waves.resultsPanel.faq.maximumAnswer"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.spentQuestion"),
      answer: t(locale, "common.no"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.selectedQuestion"),
      answer: t(locale, "waves.resultsPanel.faq.selectedAnswer"),
    },
    {
      question: t(locale, "waves.resultsPanel.faq.removeQuestion"),
      answer: t(locale, "waves.resultsPanel.faq.removeAnswer"),
    },
  ];
}

function getEligibilityRules(locale: SupportedLocale): readonly IconListItem[] {
  return [
    {
      key: "meme-card-artist",
      type: "check",
      content: t(locale, "waves.resultsPanel.faq.previouslyDropped"),
    },
    {
      key: "memes-nominee-rep",
      type: "check",
      content: t(locale, "waves.resultsPanel.faq.nominated", {
        amount: formatInteger(locale, 50000),
      }),
    },
  ];
}

function getQualityNotes(locale: SupportedLocale) {
  return [
    t(locale, "waves.resultsPanel.faq.quality"),
    t(locale, "waves.resultsPanel.faq.lowEffort"),
  ] as const;
}

function getMintStats(locale: SupportedLocale) {
  return [
    { label: t(locale, "waves.resultsPanel.faq.price"), value: "0.06529 ETH" },
    {
      label: t(locale, "waves.resultsPanel.faq.editions"),
      value: t(locale, "waves.resultsPanel.faq.currentEditions"),
    },
  ] as const;
}

function cx(...classes: ReadonlyArray<string | false | null | undefined>) {
  return classes
    .filter((className): className is string => Boolean(className))
    .join(" ");
}

function FaqLink({
  href,
  children,
  className,
}: Readonly<{
  href: string;
  children: string;
  className?: string;
}>) {
  const locale = useBrowserLocale();
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t(locale, "waves.resultsPanel.faq.externalLink", {
        label: children,
      })}
      className={cx(
        "tw-inline-flex tw-items-center tw-gap-[5px] tw-rounded-md tw-text-sm tw-font-medium tw-text-primary-300 tw-no-underline tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-primary-400",
        className
      )}
    >
      <span>{children}</span>
      <ArrowTopRightOnSquareIcon
        className="tw-size-3.5 tw-flex-shrink-0 tw-opacity-70"
        aria-hidden="true"
      />
    </Link>
  );
}

function QaPair({
  question,
  children,
}: Readonly<{
  question: string;
  children: ReactNode;
}>) {
  return (
    <div className="tw-space-y-[5px]">
      <h4 className="tw-mb-0 tw-text-sm tw-font-medium tw-leading-6 tw-text-iron-50">
        {question}
      </h4>
      <div className="tw-text-sm tw-leading-6 tw-text-iron-400">{children}</div>
    </div>
  );
}

function QaList({
  items,
  className,
}: Readonly<{
  items: readonly QaItem[];
  className?: string;
}>) {
  return (
    <div className={cx("tw-flex tw-flex-col tw-gap-[21px]", className)}>
      {items.map((item) => (
        <QaPair key={item.question} question={item.question}>
          {item.answer}
        </QaPair>
      ))}
    </div>
  );
}

function NeatList({ items }: Readonly<{ items: readonly string[] }>) {
  return (
    <ul className="tw-my-[13px] tw-flex tw-list-none tw-flex-col tw-gap-[8px] tw-p-0">
      {items.map((item) => (
        <li
          key={item}
          className="tw-relative tw-pl-[21px] tw-text-sm tw-leading-6 tw-text-iron-300 before:tw-absolute before:tw-left-0 before:tw-top-[0.7rem] before:tw-size-1 before:tw-rounded-full before:tw-bg-iron-500 before:tw-content-['']"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

function AttentionBox({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="tw-my-[21px] tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-bg-black/20 tw-p-[13px]">
      {children}
    </div>
  );
}

function IconList({ items }: Readonly<{ items: readonly IconListItem[] }>) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-[13px]">
      {items.map((item) => {
        const Icon = item.type === "check" ? CheckIcon : XMarkIcon;
        const iconClassName =
          item.type === "check"
            ? "tw-text-emerald-400"
            : "tw-text-red tw-opacity-80";

        return (
          <div
            key={item.key}
            className="tw-flex tw-items-start tw-gap-[13px] tw-text-sm tw-leading-6 tw-text-iron-300"
          >
            <Icon
              className={cx(
                "tw-mt-[3px] tw-size-4 tw-flex-shrink-0",
                iconClassName
              )}
              aria-hidden="true"
            />
            <span>{item.content}</span>
          </div>
        );
      })}
    </div>
  );
}

function VotingTimeline() {
  const locale = useBrowserLocale();
  return (
    <div className="tw-relative tw-my-[21px] tw-flex tw-flex-col tw-gap-[21px] tw-pl-[21px]">
      <div className="tw-absolute tw-bottom-1.5 tw-left-1 tw-top-1.5 tw-w-px tw-bg-gradient-to-b tw-from-iron-700 tw-via-primary-500/50 tw-to-emerald-500/70 tw-opacity-40" />
      {getVotingPhases(locale).map((phase) => (
        <div key={phase.label} className="tw-relative">
          <div
            className={cx(
              "tw-absolute -tw-left-5 tw-top-1.5 tw-z-10 tw-size-2.5 tw-rounded-full tw-border-2 tw-border-solid tw-bg-iron-950",
              phase.dotClassName
            )}
          />
          <div className="tw-mb-[5px] tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-[13px]">
            <h4 className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-50">
              {phase.label}
            </h4>
            <span
              className={cx(
                "tw-min-w-0 tw-break-words tw-text-[11px] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-wider",
                phase.timeClassName
              )}
            >
              {phase.time}
            </span>
          </div>
          <p className="tw-mb-0 tw-text-[13px] tw-leading-6 tw-text-iron-300">
            {phase.description}
          </p>
        </div>
      ))}
    </div>
  );
}

function StatsRow({
  items,
}: Readonly<{
  items: ReadonlyArray<{ readonly label: string; readonly value: string }>;
}>) {
  return (
    <div className="tw-my-[21px] tw-flex tw-flex-col tw-gap-[21px] tw-border-x-0 tw-border-y tw-border-solid tw-border-white/[0.04] tw-py-[13px] sm:tw-flex-row sm:tw-gap-[34px]">
      {items.map((item) => (
        <div key={item.label}>
          <p className="tw-mb-[5px] tw-text-[11px] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-wider tw-text-iron-500">
            {item.label}
          </p>
          <p className="tw-mb-0 tw-text-sm tw-font-medium tw-leading-6 tw-text-iron-50">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function IntroContent() {
  const locale = useBrowserLocale();
  return <QaList items={getIntroAnswers(locale)} />;
}

function GoalsContent() {
  const locale = useBrowserLocale();
  return (
    <>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.decentralizedCurationDescription")}
      </p>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.collectionExcellenceGoal")}
      </p>
      <p className="tw-mb-2 tw-text-iron-200">
        {t(locale, "waves.resultsPanel.faq.excellenceFormatsIntro")}
      </p>
      <NeatList items={getExcellenceTypes(locale)} />
      <AttentionBox>
        <p className="tw-mb-[13px] tw-font-medium tw-text-iron-100">
          {t(locale, "waves.resultsPanel.faq.artistBriefReadingPrompt")}
        </p>
        <p className="tw-mb-[13px] tw-text-[13px] tw-leading-6 tw-text-iron-400">
          {t(locale, "waves.resultsPanel.faq.briefExplanation")}
        </p>
        <FaqLink
          href={LINKS.artistBrief}
          className="tw-min-h-11 tw-border tw-border-solid tw-border-white/10 tw-bg-white/[0.04] tw-px-[13px] tw-py-[8px] desktop-hover:hover:tw-bg-white/[0.08]"
        >
          {t(locale, "waves.resultsPanel.faq.actionReadArtistBrief")}
        </FaqLink>
      </AttentionBox>
      <p className="tw-mb-0 tw-text-xs tw-leading-5 tw-text-iron-500">
        {t(locale, "waves.resultsPanel.faq.presentationNote")}
      </p>
    </>
  );
}

function NotGoalsContent() {
  const locale = useBrowserLocale();
  return <IconList items={getNonGoals(locale)} />;
}

function VotingContent({ wave }: Readonly<{ wave: ApiWave }>) {
  const locale = useBrowserLocale();
  const checkpointSchedule = (
    <span className="tw-font-medium tw-text-iron-100" key="schedule">
      {tRich(locale, "memesCheckpoint.faq.schedule", {
        time: (
          <UtcScheduleTime
            key="time"
            time={getCheckpointUtcTime(wave)}
            weekdays={MEMES_CHECKPOINT_UTC_WEEKDAYS}
            locale={locale}
          />
        ),
      })}
    </span>
  );

  return (
    <>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.continuousLeaderboardDescription")}
      </p>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.selectionFrequency")}
      </p>
      <p className="tw-mb-[13px]">
        {tRich(locale, "memesCheckpoint.faq.checkpointTimes", {
          schedule: checkpointSchedule,
        })}
      </p>
      <p className="tw-mb-[13px]">
        {tRich(locale, "waves.resultsPanel.faq.winningMetric", {
          metric: (
            <span className="tw-font-medium tw-text-iron-100" key="metric">
              {t(locale, "waves.resultsPanel.faq.voteName")}
            </span>
          ),
        })}
      </p>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.votingAverage")}
      </p>
      <p className="tw-mb-[21px] tw-text-iron-400">
        {t(locale, "waves.resultsPanel.faq.votingPurpose")}
      </p>

      <h4 className="tw-mb-[8px] tw-text-sm tw-font-medium tw-text-iron-50">
        {t(locale, "waves.resultsPanel.faq.votingPhasesIntro")}
      </h4>
      <VotingTimeline />

      <QaList
        items={getVotingAnswers(locale)}
        className="tw-mt-[34px] tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.05] tw-pt-[21px]"
      />
    </>
  );
}

function SubmissionContent() {
  const locale = useBrowserLocale();
  return (
    <>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.submissionEligibilityIntro")}
      </p>
      <div className="tw-mb-[34px]">
        <IconList items={getEligibilityRules(locale)} />
      </div>

      <div className="tw-flex tw-flex-col tw-gap-[21px]">
        <QaPair
          question={t(locale, "waves.resultsPanel.faq.nominationQuestion")}
        >
          <p className="tw-mb-[13px]">
            {t(locale, "waves.resultsPanel.faq.nominationHelp")}
          </p>
          <FaqLink href={LINKS.nominationWave}>
            {t(locale, "waves.resultsPanel.faq.nominationWaveLink")}
          </FaqLink>
        </QaPair>

        <p className="tw-mb-0">
          {t(locale, "waves.resultsPanel.faq.cardLimit")}
        </p>
      </div>

      <AttentionBox>
        <p className="tw-mb-[8px] tw-font-medium tw-text-iron-100">
          {t(locale, "waves.resultsPanel.faq.briefReminder")}
        </p>
        <NeatList items={getQualityNotes(locale)} />
      </AttentionBox>

      <div className="tw-flex tw-flex-col tw-gap-[21px]">
        <QaPair question={t(locale, "waves.resultsPanel.faq.feedbackQuestion")}>
          {t(locale, "waves.resultsPanel.faq.feedbackGroup", {
            artists: formatList(locale, ["@6529er", "@teexels", "@darrensrs"]),
          })}
        </QaPair>
        <QaPair question={t(locale, "waves.resultsPanel.faq.generalQuestion")}>
          <p className="tw-mb-[13px]">
            {t(locale, "waves.resultsPanel.faq.generalHelp")}
          </p>
          <FaqLink href={LINKS.faqWave}>
            {t(locale, "waves.resultsPanel.faq.faqWaveLink")}
          </FaqLink>
        </QaPair>
      </div>
    </>
  );
}

function TdhContent() {
  const locale = useBrowserLocale();
  return (
    <>
      <p className="tw-mb-2">
        {t(locale, "waves.resultsPanel.faq.tdhCentralMetric")}
      </p>
      <p className="tw-mb-[21px]">
        {t(locale, "waves.resultsPanel.faq.tdhMetricDescription")}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-x-[21px] tw-gap-y-[13px]">
        <FaqLink href={LINKS.tdhTheory}>
          {t(locale, "waves.resultsPanel.faq.theoryLabel")}
        </FaqLink>
        <FaqLink href={LINKS.tdhFormula}>
          {t(locale, "waves.resultsPanel.faq.formulaLabel")}
        </FaqLink>
      </div>
    </>
  );
}

function MintingContent() {
  const locale = useBrowserLocale();
  return (
    <>
      <p className="tw-mb-0">{t(locale, "waves.resultsPanel.faq.mintSame")}</p>
      <StatsRow items={getMintStats(locale)} />
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.mintEligibility", {
          phases: formatList(locale, ["P0", "P1", "P2"], {
            type: "disjunction",
          }),
        })}
      </p>
      <p className="tw-mb-[13px]">
        {t(locale, "waves.resultsPanel.faq.advancePriority")}
      </p>
      <FaqLink href={LINKS.subscriptions} className="tw-mb-[34px]">
        {t(locale, "waves.resultsPanel.faq.subscriptions")}
      </FaqLink>
      <p className="tw-mb-0 tw-font-medium tw-text-iron-100">
        {t(locale, "waves.resultsPanel.faq.welcomeAboardHeading")}
      </p>
    </>
  );
}

function getFaqSections(
  locale: SupportedLocale
): readonly WaveFaqSection<FaqSectionId>[] {
  return [
    {
      id: "intro",
      title: t(locale, "waves.resultsPanel.faq.intro"),
      Icon: InformationCircleIcon,
      Content: IntroContent,
    },
    {
      id: "goals",
      title: t(locale, "waves.resultsPanel.faq.goals"),
      Icon: FlagIcon,
      Content: GoalsContent,
    },
    {
      id: "not-goals",
      title: t(locale, "waves.resultsPanel.faq.nonGoals"),
      Icon: NoSymbolIcon,
      Content: NotGoalsContent,
    },
    {
      id: "voting",
      title: t(locale, "waves.resultsPanel.faq.voting"),
      Icon: ChartBarIcon,
      Content: VotingContent,
    },
    {
      id: "submission",
      title: t(locale, "waves.resultsPanel.faq.submission"),
      Icon: ArrowUpTrayIcon,
      Content: SubmissionContent,
    },
    {
      id: "tdh",
      title: t(locale, "waves.resultsPanel.faq.tdh"),
      Icon: ArrowTrendingUpIcon,
      Content: TdhContent,
    },
    {
      id: "minting",
      title: t(locale, "waves.resultsPanel.faq.minting"),
      Icon: SparklesIcon,
      Content: MintingContent,
    },
  ];
}

const MyStreamWaveFAQ: React.FC<MyStreamWaveFAQProps> = ({ wave }) => {
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const locale = useBrowserLocale();
  const { setActiveContentTab } = useContentTab();
  const { faqViewStyle } = useLayout();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Partial<Record<FaqSectionId, HTMLElement | null>>>(
    {}
  );
  const [openSectionId, setOpenSectionId] = useState<FaqSectionId | null>(
    DEFAULT_OPEN_SECTION_ID
  );
  const [pendingScrollSectionId, setPendingScrollSectionId] =
    useState<FaqSectionId | null>(null);

  useEffect(() => {
    setActiveContentTab(MyStreamWaveTab.FAQ);
  }, [setActiveContentTab]);

  useEffect(() => {
    if (!pendingScrollSectionId || pendingScrollSectionId !== openSectionId) {
      return;
    }

    const timeoutId = globalThis.setTimeout(
      () => {
        const scrollContainer = scrollContainerRef.current;
        const targetSection = sectionRefs.current[pendingScrollSectionId];

        if (scrollContainer && targetSection) {
          const containerTop = scrollContainer.getBoundingClientRect().top;
          const sectionTop = targetSection.getBoundingClientRect().top;

          scrollContainer.scrollTo({
            top: scrollContainer.scrollTop + sectionTop - containerTop,
            behavior: shouldReduceMotion ? "auto" : "smooth",
          });
        }

        setPendingScrollSectionId(null);
      },
      shouldReduceMotion ? 0 : FAQ_SCROLL_ALIGNMENT_DELAY_MS
    );

    return () => globalThis.clearTimeout(timeoutId);
  }, [openSectionId, pendingScrollSectionId, shouldReduceMotion]);

  const handleSectionToggle = (sectionId: FaqSectionId) => {
    const nextOpenSectionId = openSectionId === sectionId ? null : sectionId;

    setOpenSectionId(nextOpenSectionId);
    setPendingScrollSectionId(nextOpenSectionId);
  };

  return (
    <div
      ref={scrollContainerRef}
      className={CONTAINER_CLASS_NAME}
      style={faqViewStyle}
    >
      <div className="tw-w-full tw-px-[8px] tw-pb-[13px] sm:tw-px-[13px]">
        <div className="tw-flex tw-flex-col tw-gap-[13px]">
          {getFaqSections(locale)
            .filter((section) => !hideNftPurchasing || section.id !== "minting")
            .map((section) => (
              <MyStreamWaveFAQAccordionItem
                key={section.id}
                section={section}
                wave={wave}
                sectionRef={(element) => {
                  sectionRefs.current[section.id] = element;
                }}
                isOpen={openSectionId === section.id}
                shouldReduceMotion={shouldReduceMotion}
                onToggle={() => handleSectionToggle(section.id)}
              />
            ))}
        </div>
      </div>
    </div>
  );
};

export default MyStreamWaveFAQ;
