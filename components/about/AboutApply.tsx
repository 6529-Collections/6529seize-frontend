"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/about-apply";
import { Fragment } from "react";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";

import UtcScheduleTime from "@/components/utils/time/UtcScheduleTime";
import { MEMES_CHECKPOINT_UTC_TIME } from "@/helpers/waves/memes-checkpoint.helpers";

import {
  ABOUT_BODY_TEXT_CLASS_NAME,
  ABOUT_CARD_CLASS_NAME,
  ABOUT_COMPACT_HEADING_CLASS_NAME,
  ABOUT_INSET_CLASS_NAME,
  ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS,
  ABOUT_PAGE_TITLE_CLASS_NAME,
  ABOUT_SECTION_DIVIDER_CLASS_NAME,
  ABOUT_SECTION_HEADING_CLASS_NAME,
} from "./AboutLayout";

const APPLY_SECTION_CLASS = `tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-py-10 sm:tw-px-2 sm:tw-py-12`;

const APPLY_SECTION_HEADING_CLASS = ABOUT_SECTION_HEADING_CLASS_NAME;

const APPLY_PANEL_CLASS = `tw-mt-6 ${ABOUT_CARD_CLASS_NAME} tw-p-5 sm:tw-p-6`;

const APPLY_DETAIL_ROW_CLASS = `tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-pb-5`;

const APPLY_DETAIL_HEADING_CLASS = ABOUT_COMPACT_HEADING_CLASS_NAME;

const APPLY_DETAIL_BODY_CLASS = `tw-m-0 tw-mt-2 ${ABOUT_BODY_TEXT_CLASS_NAME}`;

const APPLY_LINK_CLASS =
  "tw-rounded-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

export default function AboutApply() {
  const locale = useBrowserLocale();

  return (
    <article
      lang={getMessageLocale(locale, "about.apply.heading")}
      className={`tw-w-full tw-pb-12 tw-text-iron-100 ${ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS}`}
    >
      <div className="tw-mx-auto tw-w-full tw-max-w-3xl">
        <header
          className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-pb-10 tw-pt-4 sm:tw-px-2 sm:tw-pb-12 sm:tw-pt-8`}
        >
          <div>
            <h1 className={ABOUT_PAGE_TITLE_CLASS_NAME}>
              {t(locale, "about.apply.heading")}
            </h1>
            <p
              className={`tw-mt-6 tw-text-pretty ${ABOUT_SECTION_HEADING_CLASS_NAME}`}
            >
              {t(locale, "about.apply.howDoesSubmissionWork")}
            </p>
            <p
              className={`tw-m-0 tw-mt-4 tw-font-semibold ${ABOUT_BODY_TEXT_CLASS_NAME}`}
            >
              {t(locale, "about.apply.twoEligibilityWaysToSubmit")}
            </p>
            <ul className="tw-m-0 tw-mt-5 tw-grid tw-list-none tw-grid-cols-1 tw-gap-3 tw-p-0 sm:tw-grid-cols-2">
              <li
                className={`tw-flex tw-items-start tw-gap-3 ${ABOUT_CARD_CLASS_NAME} tw-p-4 ${ABOUT_BODY_TEXT_CLASS_NAME}`}
              >
                <ApplyCheckIcon />
                <span>
                  {tRich(locale, "about.apply.previouslyDroppedMemeCard", {
                    part1: (
                      <Fragment key="part1">
                        <strong className="tw-font-semibold tw-text-iron-100">
                          {t(locale, "about.apply.previousMemeArtistLabel")}
                        </strong>
                      </Fragment>
                    ),
                  })}
                </span>
              </li>
              <li
                className={`tw-flex tw-items-start tw-gap-3 ${ABOUT_CARD_CLASS_NAME} tw-p-4 ${ABOUT_BODY_TEXT_CLASS_NAME}`}
              >
                <ApplyCheckIcon />
                <span>
                  {tRich(locale, "about.apply.nominatedWithMemeNomineeRep", {
                    part1: (
                      <Fragment key="part1">
                        <strong className="tw-font-semibold tw-text-iron-100">
                          {t(locale, "about.apply.communityNominationLabel")}
                        </strong>
                      </Fragment>
                    ),
                  })}
                </span>
              </li>
            </ul>
          </div>
        </header>

        <section
          aria-labelledby="seeking-nomination-heading"
          className={APPLY_SECTION_CLASS}
        >
          <h2
            className={APPLY_SECTION_HEADING_CLASS}
            id="seeking-nomination-heading"
          >
            {t(locale, "about.apply.seekingNominationNewArtists")}
          </h2>
          <div className={APPLY_PANEL_CLASS}>
            <p className={`tw-m-0 ${ABOUT_BODY_TEXT_CLASS_NAME}`}>
              {tRich(locale, "about.apply.visitWaveShareWorkAndStory", {
                link1: (
                  <Fragment key="link1">
                    <a
                      className={APPLY_LINK_CLASS}
                      href="https://6529.io/waves/0ecb95d0-d8f2-48e8-8137-bfa71ee8593c"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {t(
                        locale,
                        "about.apply.theMemesSeekingNominationLinkText"
                      )}
                    </a>
                  </Fragment>
                ),
              })}
            </p>

            <div className={`tw-mt-6 ${APPLY_DETAIL_ROW_CLASS}`}>
              <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                {t(locale, "about.apply.gatherSupport")}
              </h3>
              <p className={APPLY_DETAIL_BODY_CLASS}>
                {t(locale, "about.apply.communityMembersNominateWithRep")}
              </p>
            </div>
            <div className="tw-pt-5">
              <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                {t(locale, "about.apply.heading.qualify")}
              </h3>
              <p className={APPLY_DETAIL_BODY_CLASS}>
                {t(locale, "about.apply.reachThresholdEligibleToSubmit")}
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="submitting-cards-heading"
          className={APPLY_SECTION_CLASS}
        >
          <h2
            className={APPLY_SECTION_HEADING_CLASS}
            id="submitting-cards-heading"
          >
            {t(locale, "about.apply.submittingMemeCardsEligibleArtists")}
          </h2>
          <div className={APPLY_PANEL_CLASS}>
            <div className={APPLY_DETAIL_ROW_CLASS}>
              <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                {t(locale, "about.apply.threeActiveSubmissions")}
              </h3>
              <p className={APPLY_DETAIL_BODY_CLASS}>
                {t(locale, "about.apply.upToThreeSimultaneousDesigns")}
              </p>
            </div>

            <div className={`tw-pt-5 ${APPLY_DETAIL_ROW_CLASS}`}>
              <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                {t(locale, "about.apply.replaceSubmissions")}
              </h3>
              <p className={APPLY_DETAIL_BODY_CLASS}>
                {t(locale, "about.apply.replaceRemovedOrSelectedSubmission")}
              </p>
            </div>

            <div className="tw-pt-5">
              <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                {t(locale, "about.apply.selectionAndScheduling")}
              </h3>
              <p className={APPLY_DETAIL_BODY_CLASS}>
                {t(locale, "about.apply.leaderboardRankingByCommunitySupport")}
              </p>
              <div
                className={`tw-mt-5 ${ABOUT_INSET_CLASS_NAME} tw-p-4 sm:tw-p-5`}
              >
                <h4 className="tw-m-0 tw-flex tw-items-center tw-gap-2.5 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-100">
                  <CalendarDaysIcon
                    aria-hidden="true"
                    className="tw-size-5 tw-shrink-0 tw-text-iron-500"
                  />
                  {t(locale, "about.apply.checkpoint.heading")}
                </h4>
                <div className="tw-mt-4 tw-space-y-3 tw-text-sm tw-leading-6 sm:tw-text-base sm:tw-leading-7">
                  <ScheduleRow
                    day={t(locale, "about.apply.checkpoint.day.monday")}
                    utcWeekday={1}
                    destination={t(
                      locale,
                      "about.apply.checkpoint.mint.wednesday"
                    )}
                  />
                  <ScheduleRow
                    day={t(locale, "about.apply.checkpoint.day.wednesday")}
                    utcWeekday={3}
                    destination={t(
                      locale,
                      "about.apply.checkpoint.mint.friday"
                    )}
                  />
                  <ScheduleRow
                    day={t(locale, "about.apply.checkpoint.day.friday")}
                    utcWeekday={5}
                    destination={t(
                      locale,
                      "about.apply.checkpoint.mint.monday"
                    )}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="creative-guidelines-heading"
          className="tw-px-1 tw-py-10 sm:tw-px-2 sm:tw-py-12"
        >
          <h2
            className={APPLY_SECTION_HEADING_CLASS}
            id="creative-guidelines-heading"
          >
            {t(locale, "about.apply.creativeGuidelinesHeading")}
          </h2>
          <div className={APPLY_PANEL_CLASS}>
            <div className={`tw-space-y-4 ${ABOUT_BODY_TEXT_CLASS_NAME}`}>
              <p className="tw-m-0">
                {tRich(locale, "about.apply.readArtistBriefBeforeSubmitting", {
                  link1: (
                    <Fragment key="link1">
                      <a
                        className={APPLY_LINK_CLASS}
                        href="https://docs.google.com/presentation/d/1Aejko31qFkAIyu-Qc3Ao9tHQGbbaFCIcqrBj_kZzo_M/edit#slide=id.p1"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {t(locale, "about.apply.artistBriefLinkText")}
                      </a>
                    </Fragment>
                  ),
                })}
              </p>
              <p className="tw-m-0">
                {t(locale, "about.apply.memeCardAnyMedium")}
              </p>
              <p className="tw-m-0">
                {t(locale, "about.apply.artistExpertiseMemesStyleMission")}
              </p>
            </div>

            <div
              className={`tw-mt-6 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-pt-6`}
            >
              <div className={APPLY_DETAIL_ROW_CLASS}>
                <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                  {t(locale, "about.apply.needArtisticFeedbackHeading")}
                </h3>
                <p
                  className={`${APPLY_DETAIL_BODY_CLASS} tw-flex tw-items-start tw-gap-3`}
                >
                  <ApplyCheckIcon />
                  <span>
                    {tRich(locale, "about.apply.artisticFeedbackGroupChat", {
                      part1: (
                        <Fragment key="part1">
                          <span className="tw-text-iron-100">@6529er</span>
                        </Fragment>
                      ),
                      part2: (
                        <Fragment key="part2">
                          <span className="tw-text-iron-100">@teexels</span>
                        </Fragment>
                      ),
                      part3: (
                        <Fragment key="part3">
                          <span className="tw-text-iron-100">@darrensrs</span>
                        </Fragment>
                      ),
                    })}
                  </span>
                </p>
              </div>

              <div className="tw-pt-5">
                <h3 className={APPLY_DETAIL_HEADING_CLASS}>
                  {t(locale, "about.apply.generalQuestionsHeading")}
                </h3>
                <p className={APPLY_DETAIL_BODY_CLASS}>
                  {tRich(locale, "about.apply.visitFaqAfterBrief", {
                    link1: (
                      <Fragment key="link1">
                        <a
                          className={APPLY_LINK_CLASS}
                          href="https://6529.io/waves/e2dae377-d27d-4a69-8b77-38d88fad4d01"
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {t(locale, "about.apply.memesFaqWaveLinkText")}
                        </a>
                      </Fragment>
                    ),
                    link2: (
                      <Fragment key="link2">
                        <a
                          className={APPLY_LINK_CLASS}
                          href="https://docs.google.com/presentation/d/1Aejko31qFkAIyu-Qc3Ao9tHQGbbaFCIcqrBj_kZzo_M/edit#slide=id.p1"
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {t(locale, "about.apply.artistBriefLinkText")}
                        </a>
                      </Fragment>
                    ),
                  })}
                </p>
                <p
                  className={`${APPLY_DETAIL_BODY_CLASS} tw-flex tw-items-start tw-gap-3`}
                >
                  <ApplyCheckIcon />
                  <span>
                    {tRich(locale, "about.apply.otherInquiriesEmail", {
                      link1: (
                        <Fragment key="link1">
                          <a
                            className={APPLY_LINK_CLASS}
                            href="mailto:collections@6529.io"
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            collections@6529.io
                          </a>
                        </Fragment>
                      ),
                    })}
                  </span>
                </p>
              </div>
            </div>

            <div
              className={`tw-mt-6 ${ABOUT_INSET_CLASS_NAME} tw-p-4 tw-text-center`}
            >
              <p className="tw-m-0 tw-text-sm tw-italic tw-leading-6 tw-text-iron-400">
                {t(locale, "about.apply.manyMessagesPatienceThanks")}
              </p>
            </div>
          </div>
        </section>
      </div>
    </article>
  );
}

function ApplyCheckIcon() {
  return (
    <CheckIcon
      aria-hidden="true"
      className="tw-mt-1 tw-size-5 tw-shrink-0 tw-stroke-[2.25] tw-text-emerald-400"
    />
  );
}

function ScheduleRow({
  day,
  utcWeekday,
  destination,
}: {
  readonly day: string;
  readonly utcWeekday: number;
  readonly destination: string;
}) {
  return (
    <div className="tw-grid tw-grid-cols-1 tw-items-start tw-gap-1 sm:tw-grid-cols-[minmax(5.75rem,auto)_minmax(0,1fr)] sm:tw-items-center sm:tw-gap-3">
      <span className="tw-font-semibold tw-text-primary-300">{day}</span>
      <span className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-2">
        <span className="tw-text-iron-400">
          <UtcScheduleTime
            time={MEMES_CHECKPOINT_UTC_TIME}
            weekdays={[utcWeekday]}
          />
        </span>
        <ArrowRightIcon
          aria-hidden="true"
          className="tw-size-4 tw-shrink-0 tw-text-iron-500"
        />
        <span className="tw-font-medium tw-text-iron-200">{destination}</span>
      </span>
    </div>
  );
}
