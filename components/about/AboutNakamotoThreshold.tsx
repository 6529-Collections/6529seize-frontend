"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/about-nakamoto-threshold";
import { CheckCircleIcon } from "@heroicons/react/24/solid";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  ABOUT_BODY_TEXT_CLASS_NAME,
  ABOUT_CARD_CLASS_NAME,
  ABOUT_MEDIA_FRAME_CLASS_NAME,
  ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS,
  ABOUT_PAGE_TITLE_CLASS_NAME,
  ABOUT_SECTION_DIVIDER_CLASS_NAME,
  ABOUT_SECTION_HEADING_CLASS_NAME,
} from "./AboutLayout";

const NAKAMOTO_EDITORIAL_GRID_CLASS =
  "tw-grid tw-grid-cols-1 tw-items-start tw-gap-4 lg:tw-grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)] lg:tw-gap-12";

const NAKAMOTO_CONTENT_CLASS = [
  ABOUT_BODY_TEXT_CLASS_NAME,
  "[&_p]:tw-mb-0 [&_p]:tw-mt-4 [&_p:first-child]:tw-mt-0",
  "[&_ol]:tw-mb-0 [&_ol]:tw-mt-4 [&_ol]:tw-space-y-2 [&_ol]:tw-pl-6 [&_ol>li]:tw-pl-1 [&_ol>li::marker]:tw-font-semibold [&_ol>li::marker]:tw-text-iron-400",
].join(" ");

const NAKAMOTO_LIST_CLASS =
  "tw-mb-0 tw-space-y-2 tw-pl-5 [&>li]:tw-pl-1 marker:tw-text-iron-500";

const NAKAMOTO_IMAGE_FRAME_CLASS = `tw-m-0 tw-overflow-hidden ${ABOUT_MEDIA_FRAME_CLASS_NAME} tw-p-2 sm:tw-p-3`;

const NAKAMOTO_CALLOUT_CLASS = `tw-mt-4 ${ABOUT_CARD_CLASS_NAME} tw-p-5 sm:tw-p-6`;

const NAKAMOTO_CHECK_LIST_CLASS =
  "tw-mb-0 tw-mt-4 tw-list-none tw-space-y-2 tw-pl-0";

function NakamotoCheckListItem({ children }: { readonly children: ReactNode }) {
  return (
    <li className="tw-flex tw-items-center tw-gap-3 tw-pl-0">
      <CheckCircleIcon
        aria-hidden="true"
        className="tw-size-5 tw-flex-none tw-text-emerald-400"
      />
      <span className="tw-min-w-0">{children}</span>
    </li>
  );
}

export default function AboutNakamotoThreshold() {
  const locale = useBrowserLocale();

  return (
    <article
      lang={getMessageLocale(
        locale,
        "about.nakamotoThreshold.nakamotoThreshold"
      )}
      className={`tw-w-full tw-pb-12 tw-text-iron-100 ${ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS}`}
    >
      <header className="tw-px-1 tw-pb-8 tw-pt-4 sm:tw-px-2 sm:tw-pb-12 sm:tw-pt-8">
        <div className="tw-max-w-4xl">
          <h1 className={ABOUT_PAGE_TITLE_CLASS_NAME}>
            {t(locale, "about.nakamotoThreshold.nakamotoThreshold")}
          </h1>
          <h2 className={`tw-mt-6 ${ABOUT_SECTION_HEADING_CLASS_NAME}`}>
            {t(locale, "about.nakamotoThreshold.whatIsNakamotoThreshold")}
          </h2>
          <div className="tw-mt-4 tw-min-w-0">
            <p className={`tw-m-0 ${ABOUT_BODY_TEXT_CLASS_NAME}`}>
              {tRich(
                locale,
                "about.nakamotoThreshold.memesInsideBaseballReference",
                {
                  link1: (
                    <Fragment key="link1">
                      <Link
                        className="tw-rounded-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                        href="https://x.com/punk6529/status/1779105411443949809"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {t(locale, "about.nakamotoThreshold.link.tweeting")}
                      </Link>
                    </Fragment>
                  ),
                }
              )}
            </p>
            <p className={`tw-m-0 tw-mt-4 ${ABOUT_BODY_TEXT_CLASS_NAME}`}>
              {t(locale, "about.nakamotoThreshold.memeCardFourRarePepeHomage")}
            </p>
            <p className={`tw-m-0 tw-mt-4 ${ABOUT_BODY_TEXT_CLASS_NAME}`}>
              {t(locale, "about.nakamotoThreshold.memeCardFourEditionCount")}
            </p>
            <div className="tw-mt-6 tw-grid tw-max-w-3xl tw-grid-cols-1 tw-items-start tw-gap-4 sm:tw-grid-cols-2 sm:tw-gap-6">
              <figure className={NAKAMOTO_IMAGE_FRAME_CLASS}>
                <Image
                  alt={t(locale, "about.nakamotoThreshold.memeCardFour")}
                  className="tw-h-auto tw-w-full tw-rounded-lg"
                  height={1464}
                  loading="eager"
                  sizes="(max-width: 639px) calc(100vw - 2rem), 23rem"
                  src="/the-memes-4.jpeg"
                  width={1000}
                />
              </figure>
              <figure className={NAKAMOTO_IMAGE_FRAME_CLASS}>
                <Image
                  alt={t(locale, "about.nakamotoThreshold.firstRarePepe")}
                  className="tw-h-auto tw-w-full tw-rounded-lg"
                  height={560}
                  loading="eager"
                  sizes="(max-width: 639px) calc(100vw - 2rem), 23rem"
                  src="/nakamoto-card-og.png"
                  width={400}
                />
              </figure>
            </div>
          </div>
        </div>
      </header>
      <NakamotoEditorialSection
        id="edition-sizes-matter"
        title={t(locale, "about.nakamotoThreshold.editionSizesMatter")}
      >
        <p>
          {t(locale, "about.nakamotoThreshold.memesLowPriceHighEditionDesign")}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.missionNotSmallWealthyCollectors"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.eyecatchingSalesUnderestimateMemes"
          )}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.nakaUnitPrice", {
            price: "6ETH",
            high: "> 20ETH",
          })}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.maximizeUnitPriceHypothetical")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.smallEditionsHurtMission")}</p>
        <p>{t(locale, "about.nakamotoThreshold.remindMeOfTheMission")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.threadAboutNakamotoThreshold")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.cardFourLowestEdition")}</p>
        <p>{t(locale, "about.nakamotoThreshold.homageToOgNaka")}</p>
        <p>{t(locale, "about.nakamotoThreshold.cardFourDecisionNotHard")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.loseMarketingValueSmallEditions")}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.editionSizesFiveHundredToTwoThousand"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.safeHurdle")}</p>
        <p>{t(locale, "about.nakamotoThreshold.nakamotoThresholdTitle")} </p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="testing-the-threshold"
        title={t(locale, "about.nakamotoThreshold.testingThresholdHeading")}
      >
        <p>{t(locale, "about.nakamotoThreshold.bearMarketCame")}</p>
        <p>{t(locale, "about.nakamotoThreshold.editionSizeCriticism")}</p>
        <p>{t(locale, "about.nakamotoThreshold.editionSizesMatchDemand")}</p>
        <p>{t(locale, "about.nakamotoThreshold.artNotScience")}</p>
        <p>{t(locale, "about.nakamotoThreshold.artistsSellOutEditions")}</p>
        <p>{t(locale, "about.nakamotoThreshold.editionSizesGrindingDown")}</p>
        <p>{t(locale, "about.nakamotoThreshold.editionAverages")}</p>
        <p>{t(locale, "about.nakamotoThreshold.editionAveragesPraise")}</p>
        <p>{t(locale, "about.nakamotoThreshold.memesMintVolume")}</p>
        <p>{t(locale, "about.nakamotoThreshold.memeCardMintRange")}</p>
        <p>{t(locale, "about.nakamotoThreshold.editionSizesNotProblem")}</p>
        <p>{t(locale, "about.nakamotoThreshold.usdNotAtBottom")}</p>
        <p>{t(locale, "about.nakamotoThreshold.ethExpensiveMintsFine")}</p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="consider-the-options"
        title={t(locale, "about.nakamotoThreshold.considerOptionsHeading")}
      >
        <p>{t(locale, "about.nakamotoThreshold.lowestEditionPromise")}</p>
        <p>{t(locale, "about.nakamotoThreshold.decisionTime")}</p>
        <p>{t(locale, "about.nakamotoThreshold.cardsBelowThreshold")}</p>
        <p>{t(locale, "about.nakamotoThreshold.whatShouldWeDo")}</p>
        <div className={NAKAMOTO_CALLOUT_CLASS}>
          <p>{t(locale, "about.nakamotoThreshold.discordDiscussionIdeas")}</p>
          <ul className={`${NAKAMOTO_LIST_CLASS} tw-mt-6 tw-list-disc`}>
            <li>
              {t(locale, "about.nakamotoThreshold.changeThresholdOption")}
            </li>
            <li>{t(locale, "about.nakamotoThreshold.mintFewerTimesOption")}</li>
            <li>
              {t(locale, "about.nakamotoThreshold.airdropCollectorsOption")}
            </li>
            <li>{t(locale, "about.nakamotoThreshold.founderMintsOption")}</li>
            <li>{t(locale, "about.nakamotoThreshold.airdropElsewhere")}</li>
          </ul>
        </div>
        <p>{t(locale, "about.nakamotoThreshold.firstOneEasiest")}</p>
        <blockquote className="tw-mx-0 tw-my-6 tw-border-y-0 tw-border-l-2 tw-border-r-0 tw-border-solid tw-border-iron-700 tw-pl-5 tw-italic tw-text-iron-300 sm:tw-pl-6">
          <p>{t(locale, "about.nakamotoThreshold.circumstancesChangeQuote")}</p>
        </blockquote>
        <p>
          {t(locale, "about.nakamotoThreshold.consideredOptionFlexibility")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.decidedAgainstTwoReasons")}</p>
        <p>{t(locale, "about.nakamotoThreshold.doWhatISay")}</p>
        <p>{t(locale, "about.nakamotoThreshold.costlyButRule")}</p>
        <p>{t(locale, "about.nakamotoThreshold.secondMoreSubtle")}</p>
        <p>{t(locale, "about.nakamotoThreshold.cryptoThingsChange")}</p>
        <p>{t(locale, "about.nakamotoThreshold.somethingStaysFixed")}</p>
        <p>{t(locale, "about.nakamotoThreshold.btcTwentyOneMillion")}</p>
        <p>{t(locale, "about.nakamotoThreshold.btcIssuanceSchedule")}</p>
        <p>{t(locale, "about.nakamotoThreshold.brightLineBtc")}</p>
        <p>{t(locale, "about.nakamotoThreshold.ethereumDecision2016")}</p>
        <p>{t(locale, "about.nakamotoThreshold.ethereumDaoFork")}</p>
        <p>{t(locale, "about.nakamotoThreshold.historyLessonBelow")}</p>
        <figure
          className={`${NAKAMOTO_IMAGE_FRAME_CLASS} tw-mt-6 tw-w-full tw-max-w-lg`}
        >
          <Image
            alt={t(locale, "about.nakamotoThreshold.ethereumDecision2016Alt")}
            className="tw-h-auto tw-w-full tw-rounded-lg"
            height={1024}
            sizes="(max-width: 767px) calc(100vw - 2rem), 32rem"
            src="/ethereum-history.png"
            width={573}
          />
        </figure>
        <p>
          {t(locale, "about.nakamotoThreshold.backToMemesAbsoluteStatements")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.concludedTwoStatements")}</p>
        <ul className={`${NAKAMOTO_LIST_CLASS} tw-mt-4`}>
          <li>{t(locale, "about.nakamotoThreshold.theyWouldBeCc0")}</li>
          <li>
            {t(locale, "about.nakamotoThreshold.cardFourLowestEditionCount")}
          </li>
        </ul>
        <p>{t(locale, "about.nakamotoThreshold.whatShouldWeDoNext")}</p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="maintaining-the-commitment"
        title={t(locale, "about.nakamotoThreshold.maintainingCommitment")}
      >
        <p>{t(locale, "about.nakamotoThreshold.twoAbsolutesNeverChange")}</p>
        <p>{t(locale, "about.nakamotoThreshold.everythingElseMightChange")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.personalCredibilityNaiveView")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.moreSubtleThanCredibility")}</p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.sharedDecisionHierarchyAgreement"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.decisionHasCosts")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.societiesCoalesceByConsensus")}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.absurdArbitraryNumberRhetoric")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.btcSupplyMythIdea")}</p>
        <p>{t(locale, "about.nakamotoThreshold.btcStickToIdealMagic")}</p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="managing-tradeoffs"
        title={t(locale, "about.nakamotoThreshold.managingTradeoffsHeading")}
      >
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.btcSacrificesForSupplyAndDecentralization"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.tradeoffsNecessaryForBtc")}</p>
        <p>{t(locale, "about.nakamotoThreshold.otherChainsOtherTradeoffs")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.btcAndMemesTradeoffParallel")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.memesAreNotBtcDisclaimer")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.sameSocialConstructionProcess")}
        </p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="implementation-pathways"
        title={t(
          locale,
          "about.nakamotoThreshold.implementationPathwaysHeading"
        )}
      >
        <p>
          {t(locale, "about.nakamotoThreshold.editionSizeImplementationStep")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.mintFewerTimesNotSolution")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.weeklyMintStillFailsThreshold")}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.smallAirdropsNetNegativeHappiness"
          )}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.topCollectorsAirdropExample", {
            artist: "@6529er",
          })}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.smallAirdropsExcludeMostCollectors"
          )}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.fairestFormulaNoPerfectFairness")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.sureOfFollowingComparison")}</p>
        <ul className={NAKAMOTO_CHECK_LIST_CLASS}>
          <NakamotoCheckListItem>
            {t(
              locale,
              "about.nakamotoThreshold.fewCollectorsFreeAirdropHappiness"
            )}
          </NakamotoCheckListItem>
          <li className="tw-pl-8">
            {t(locale, "about.nakamotoThreshold.wouldBeMuchLessThanFragment")}
          </li>
          <NakamotoCheckListItem>
            {t(
              locale,
              "about.nakamotoThreshold.nakamotoThresholdUnclaimedAnnoyance"
            )}
          </NakamotoCheckListItem>
        </ul>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdAirdropFairnessDiscussions"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdAirdropFormulaArgument"
          )}
        </p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="decision-time"
        title={t(locale, "about.nakamotoThreshold.decisionTimeHeading")}
      >
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdCardNotMintingOut"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdOnlyControlledAction"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdSelfMintOverLimit"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdRepeatedSelfMint"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.nakamotoThresholdEthTiedUp")}</p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdPayingThePriceRule"
          )}
        </p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="count-the-costs"
        title={t(locale, "about.nakamotoThreshold.countTheCostsHeading")}
      >
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdSelfMintCringeClaim"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdOpenSelfMinting"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdSacrificeBucket"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdMemeCardConcentration"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdMemeCardsDistributedOwnership"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.nakamotoThresholdUberChads")}</p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdUniqueOwnershipRates"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.highNumbers")}</p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdAntiSybilObsession"
          )}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.nakamotoThresholdEasySacrifice")}
        </p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="bigger-plans"
        title={t(locale, "about.nakamotoThreshold.biggerPlansHeading")}
      >
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdLongTermSolution"
          )}
        </p>
        <p>
          {t(locale, "about.nakamotoThreshold.nakamotoThresholdStopgapMinting")}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.nakamotoThresholdEthOrHikingLoss"
          )}
        </p>
        <div className={NAKAMOTO_CALLOUT_CLASS}>
          <p>
            {tRich(
              locale,
              "about.nakamotoThreshold.nakamotoThresholdSzn7Airdrop",
              {
                part1: (
                  <Fragment key="part1">
                    <strong className="tw-mt-1 tw-block tw-font-semibold tw-text-iron-100">
                      research.6529.eth
                    </strong>
                  </Fragment>
                ),
              }
            )}
          </p>
          <p>{t(locale, "about.nakamotoThreshold.expertiseAccount")}</p>
        </div>
        <p>{t(locale, "about.nakamotoThreshold.expertDelegation")}</p>
        <p>{t(locale, "about.nakamotoThreshold.researchNameMeaning")}</p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="research-what"
        title={t(locale, "about.nakamotoThreshold.researchWhatHeading")}
      >
        <p>
          {t(locale, "about.nakamotoThreshold.artCollectionResearchQuestion")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.futureResearchInstitutions")}</p>
        <p>{t(locale, "about.nakamotoThreshold.plantingResearchSeeds")}</p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="evaluating-the-outcome"
        title={t(locale, "about.nakamotoThreshold.evaluatingOutcomeHeading")}
      >
        <p>{t(locale, "about.nakamotoThreshold.happyWithSolution")}</p>
        <ul className={NAKAMOTO_CHECK_LIST_CLASS}>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.priorityHierarchy")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.removesDependencyOnAuthor")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.futureSeed")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.noRealNegatives")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.aestheticallyPleasing")}
          </NakamotoCheckListItem>
        </ul>
        <p>{t(locale, "about.nakamotoThreshold.happyWithProcess")}</p>
        <ul className={NAKAMOTO_CHECK_LIST_CLASS}>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.monthsToFigureOut")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.interimMintDecision")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.civilizedGroupDiscussion")}
          </NakamotoCheckListItem>
        </ul>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="good-decision-making-is-hard"
        title={t(
          locale,
          "about.nakamotoThreshold.goodDecisionMakingHardHeading"
        )}
      >
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.overthinkingDefiningCharacteristic"
          )}
        </p>
        <p>
          {t(
            locale,
            "about.nakamotoThreshold.excellentDecisionsRequireThinking"
          )}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.groupCultureLongRun")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.collectiveDecisionsAllAlpha")}
        </p>
      </NakamotoEditorialSection>
      <NakamotoEditorialSection
        id="stacking-goods"
        title={t(locale, "about.nakamotoThreshold.stackingGoodsHeading")}
      >
        <p>{t(locale, "about.nakamotoThreshold.stackingPublicGoodsMemes")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.voluntaryCulturalCycleIntro")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.cycleIntro")}</p>
        <ul className={NAKAMOTO_CHECK_LIST_CLASS}>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.collectorsMintCuratedArt")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.artEntersPublicDomain")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.buildSoftwareInPublicDomain")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.artWillSupportScience")}
          </NakamotoCheckListItem>
          <NakamotoCheckListItem>
            {t(locale, "about.nakamotoThreshold.fourthPublicGood")}
          </NakamotoCheckListItem>
        </ul>
        <p>{t(locale, "about.nakamotoThreshold.loweringMintCostOption")}</p>
        <p>
          {t(locale, "about.nakamotoThreshold.mintPriceIndependentQuestion")}
        </p>
        <p>{t(locale, "about.nakamotoThreshold.mintPriceNotSystemAbsolute")}</p>
      </NakamotoEditorialSection>
    </article>
  );
}

function NakamotoEditorialSection({
  children,
  id,
  title,
}: {
  readonly children: ReactNode;
  readonly id: string;
  readonly title: string;
}) {
  const headingId = `nakamoto-${id}-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className={`${NAKAMOTO_EDITORIAL_GRID_CLASS} tw-border-0 tw-border-t tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-py-8 sm:tw-px-2 sm:tw-py-12`}
    >
      <div className="lg:tw-sticky lg:tw-top-28">
        <h2 className={ABOUT_SECTION_HEADING_CLASS_NAME} id={headingId}>
          {title}
        </h2>
      </div>
      <div className={`tw-min-w-0 ${NAKAMOTO_CONTENT_CLASS}`}>{children}</div>
    </section>
  );
}
