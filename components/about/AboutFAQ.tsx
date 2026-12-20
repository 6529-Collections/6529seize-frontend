"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDate } from "@/i18n/format";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/about-faq";
import NftPurchasingGate from "@/components/common/NftPurchasingGate";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import {
  ABOUT_BODY_TEXT_CLASS_NAME,
  ABOUT_MEDIA_FRAME_CLASS_NAME,
  ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS,
  ABOUT_PAGE_TITLE_CLASS_NAME,
  ABOUT_SECTION_DIVIDER_CLASS_NAME,
  ABOUT_SECTION_HEADING_CLASS_NAME,
} from "./AboutLayout";

const FAQ_EDITORIAL_GRID_CLASS =
  "tw-grid tw-grid-cols-1 tw-items-start tw-gap-4 lg:tw-grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)] lg:tw-gap-12";

const FAQ_CONTENT_CLASS = ABOUT_BODY_TEXT_CLASS_NAME;

const FAQ_EDITORIAL_BODY_CLASS = [
  "tw-min-w-0",
  ABOUT_BODY_TEXT_CLASS_NAME,
  "[&_a]:tw-break-words [&_a]:tw-rounded-sm [&_a]:tw-font-medium [&_a]:tw-text-primary-300 [&_a]:tw-underline [&_a]:tw-decoration-primary-400/50 [&_a]:tw-underline-offset-4 [&_a:hover]:tw-text-primary-400 [&_a:focus-visible]:tw-outline-none [&_a:focus-visible]:tw-ring-2 [&_a:focus-visible]:tw-ring-primary-400",
  "[&_dd]:tw-m-0 [&_dl]:tw-mb-0 [&_dl]:tw-mt-5 [&_dt]:tw-mb-2 [&_dt]:tw-mt-5 [&_dt]:tw-font-semibold [&_dt]:tw-text-iron-100",
  "[&_em]:tw-text-iron-200 [&_p]:tw-mb-0 [&_p]:tw-mt-4 [&_strong]:tw-font-semibold [&_strong]:tw-text-iron-100",
  "[&_h3]:tw-mb-0 [&_h3]:tw-mt-8 [&_h3]:tw-text-lg [&_h3]:tw-font-semibold [&_h3]:tw-leading-7 [&_h3]:tw-text-iron-100",
  "[&_ol]:tw-mb-0 [&_ol]:tw-mt-4 [&_ol]:tw-space-y-2 [&_ol]:tw-pl-6 [&_ol>li]:tw-pl-1 [&_ol>li::marker]:tw-font-semibold [&_ol>li::marker]:tw-text-iron-400",
  "[&_ul]:tw-mb-0 [&_ul]:tw-mt-4 [&_ul]:tw-space-y-2 [&_ul]:tw-pl-5 [&_ul>li]:tw-pl-1 [&_ul>li::marker]:tw-text-iron-500",
  "[&>dl:first-child]:tw-mt-0 [&>h3:first-child]:tw-mt-0 [&>ol:first-child]:tw-mt-0 [&>p:first-child]:tw-mt-0 [&>ul:first-child]:tw-mt-0",
].join(" ");

const FAQ_QUESTION_HEADING_CLASS = ABOUT_SECTION_HEADING_CLASS_NAME;

const FAQ_EDITORIAL_SECTION_CLASS = `${FAQ_EDITORIAL_GRID_CLASS} tw-border-0 tw-border-t tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-py-8 sm:tw-px-2 sm:tw-py-12`;

const FAQ_IMAGE_FRAME_CLASS = `tw-mx-0 tw-mb-0 tw-mt-6 tw-overflow-hidden ${ABOUT_MEDIA_FRAME_CLASS_NAME} tw-p-2 sm:tw-p-3`;

export default function AboutFAQ() {
  const locale = useBrowserLocale();

  return (
    <article
      lang={getMessageLocale(locale, "about.faq.faqPageTitle")}
      className={`tw-w-full tw-pb-12 tw-text-iron-100 ${ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS}`}
    >
      <header
        className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-pb-10 tw-pt-4 sm:tw-px-2 sm:tw-pb-12 sm:tw-pt-8`}
      >
        <div className="tw-max-w-4xl">
          <h1 className={ABOUT_PAGE_TITLE_CLASS_NAME}>
            {t(locale, "about.faq.faqPageTitle")}
          </h1>
          <h2
            className={`tw-mt-6 tw-text-pretty ${ABOUT_SECTION_HEADING_CLASS_NAME}`}
          >
            {t(locale, "about.faq.faqWhatIs6529")}
          </h2>
          <div className={`tw-mt-4 tw-space-y-4 ${ABOUT_BODY_TEXT_CLASS_NAME}`}>
            <p className="tw-m-0">
              {t(locale, "about.faq.networkStateDescription")}
            </p>
            <p className="tw-m-0">
              {t(locale, "about.faq.networkStateParticipation")}
            </p>
            <p className="tw-m-0">{t(locale, "about.faq.theMemesOverview")}</p>
            <p className="tw-m-0">{t(locale, "about.faq.onChainGovernance")}</p>
            <p className="tw-m-0">
              {t(locale, "about.faq.decentralizationComparison")}
            </p>
          </div>
        </div>
      </header>

      <div className={FAQ_CONTENT_CLASS}>
        <section>
          <ul className="tw-m-0 tw-list-none tw-p-0">
            <FAQQuestion title={t(locale, "about.faq.gettingStartedHeading")}>
              <p>{t(locale, "about.faq.gettingStartedIntro")}</p>
              <ol>
                <li>
                  {tRich(locale, "about.faq.goToLink", {
                    link1: (
                      <Fragment key="link1">
                        <a href="https://6529.io">6529.io.</a>
                      </Fragment>
                    ),
                  })}
                </li>
                <li>
                  {tRich(locale, "about.faq.connectWalletWithLink", {
                    link1: (
                      <Fragment key="link1">
                        <a href="#what-is-a-wallet">
                          {t(locale, "about.faq.walletExplanationLink")}
                        </a>
                      </Fragment>
                    ),
                  })}
                </li>
                <li>{t(locale, "about.faq.createProfileStep")}</li>
                <li>{t(locale, "about.faq.startExploringStep")}</li>
              </ol>
              <p>{t(locale, "about.faq.networkParticipationOptions")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whatAreWaves")}>
              <p>{t(locale, "about.faq.wavesDescription")}</p>
              <p>{t(locale, "about.faq.wavePurpose")}</p>
              <p>{t(locale, "about.faq.waveExamples")}</p>
              <figure className={FAQ_IMAGE_FRAME_CLASS}>
                <Image
                  alt={t(locale, "about.faq.images.wavesAlt")}
                  className="tw-h-auto tw-w-full tw-rounded-lg"
                  height={1284}
                  sizes="(max-width: 767px) calc(100vw - 2rem), 56rem"
                  src="/faq-waves-view.jpg"
                  width={2626}
                />
              </figure>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whatIsMyProfile")}>
              <p>{t(locale, "about.faq.profileIdentityDescription")}</p>
              <figure className={FAQ_IMAGE_FRAME_CLASS}>
                <Image
                  alt={t(locale, "about.faq.profileViewImageAlt")}
                  className="tw-h-auto tw-w-full tw-rounded-lg"
                  height={846}
                  sizes="(max-width: 767px) calc(100vw - 2rem), 56rem"
                  src="/faq-profile.jpg"
                  width={2076}
                />
              </figure>
              <p>{t(locale, "about.faq.keyComponents")}</p>
              <dl>
                <dt>{t(locale, "about.faq.totalDaysHeldLabel")}</dt>
                <dd>
                  <ul>
                    <li>{t(locale, "about.faq.tdhExplanation")}</li>
                    <li>{t(locale, "about.faq.holdingInfluenceStatement")}</li>
                    <li>{t(locale, "about.faq.tdhRepNicCredits")}</li>
                  </ul>
                </dd>

                <dt>{t(locale, "about.faq.reputationRep")}</dt>
                <dd>
                  <ul>
                    <li>{t(locale, "about.faq.reputationReflectsSkills")}</li>
                    <li>{t(locale, "about.faq.reputationSignalsTrust")}</li>
                  </ul>
                </dd>

                <dt>{t(locale, "about.faq.networkIdentityCheck")}</dt>
                <dd>
                  <ul>
                    <li>{t(locale, "about.faq.identityCheckNetworkRating")}</li>
                    <li>
                      {t(locale, "about.faq.identityCheckAccuracyLabels")}
                    </li>
                  </ul>
                </dd>
              </dl>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.faqHowSystemWorks")}>
              <p>{t(locale, "about.faq.faqFlywheelIntro")}</p>
              <p>
                <strong>
                  {t(
                    locale,
                    "about.faq.emphasis.memesTDHReputationCoordination"
                  )}
                </strong>
              </p>
              <ul>
                <li>{t(locale, "about.faq.memeCardsCreateCulture")}</li>
                <li>{t(locale, "about.faq.holdingMemeCardsBuildsTdh")}</li>
                <li>{t(locale, "about.faq.tdhProvidesCredibility")}</li>
                <li>
                  {t(locale, "about.faq.credibleIdentityEnablesCoordination")}
                </li>
              </ul>
              <p>{t(locale, "about.faq.networkLoopGrowth")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.faqWhyMemesMatter")}>
              <p>{t(locale, "about.faq.newSystemsNeedNewCultures")}</p>
              <ul>
                <li>{t(locale, "about.faq.economicFreedom")}</li>
                <li>{t(locale, "about.faq.openSystems")}</li>
                <li>{t(locale, "about.faq.digitalRights")}</li>
              </ul>
              <p>{t(locale, "about.faq.culturalImpactAtScale")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.faqWhatAreMemes")}>
              <p>{t(locale, "about.faq.memesCommunityCuratedCollection")}</p>
              <p>{t(locale, "about.faq.memesThreeRoles")}</p>
              <ul>
                <li>{t(locale, "about.faq.culturalExpression")}</li>
                <li>{t(locale, "about.faq.coordinationMechanism")}</li>
                <li>{t(locale, "about.faq.publicGoodsFunding")}</li>
              </ul>
              <p>{t(locale, "about.faq.memeCardsReleaseSchedule")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whyCollectMemeCards")}>
              <p>{t(locale, "about.faq.collectingTheMemesBenefits")}</p>
              <ul>
                <li>{t(locale, "about.faq.earnTdhOverTime")}</li>
                <li>{t(locale, "about.faq.supportPublicGoods")}</li>
                <li>{t(locale, "about.faq.ownCulturallyMeaningfulArt")}</li>
              </ul>
              <p>{t(locale, "about.faq.holdingIncreasesInfluence")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.howMemeDropsWork")}>
              <ul>
                <li>{t(locale, "about.faq.dropDaysSchedule")}</li>
                <li>{t(locale, "about.faq.communityVotesWithTdh")}</li>
                <li>{t(locale, "about.faq.mintPricePerEdition")}</li>
                <li>{t(locale, "about.faq.mintOrCollectSecondary")}</li>
              </ul>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.doMemeCardsHaveUtility")}>
              <p>{t(locale, "about.faq.memeCardsGenerateTdh")}</p>
              <p>{t(locale, "about.faq.memeCardOwnershipAndTdh")}</p>
            </FAQQuestion>

            <FAQQuestion
              title={t(locale, "about.faq.participateBeyondCollecting")}
            >
              <p>{t(locale, "about.faq.noCollectionNeededToParticipate")}</p>
              <p>{t(locale, "about.faq.howToHelp")}</p>
              <ul>
                <li>{t(locale, "about.faq.joinWavesConversations")}</li>
                <li>{t(locale, "about.faq.contributeIdeas")}</li>
                <li>{t(locale, "about.faq.helpCurateContent")}</li>
                <li>{t(locale, "about.faq.buildToolsOrProjects")}</li>
                <li>{t(locale, "about.faq.coordinateNonTdhVotes")}</li>
              </ul>
              <p>{t(locale, "about.faq.participationBuildsReputation")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.longTermVision")}>
              <p>{t(locale, "about.faq.nationScaleImpactAim")}</p>
              <ul>
                <li>{t(locale, "about.faq.humansAndAiCoordinateWork")}</li>
                <li>
                  {t(locale, "about.faq.capitalAllocatedThroughReputation")}
                </li>
                <li>{t(locale, "about.faq.publicGoodsFundedAtScale")}</li>
              </ul>
              <p>{t(locale, "about.faq.newModelForGlobalOrganization")}</p>
            </FAQQuestion>

            <FAQQuestion
              title={t(locale, "about.faq.howEverythingFitsTogetherHeading")}
            >
              <ul>
                <li>
                  {t(locale, "about.faq.memesCreateCultureAndFundSystem")}
                </li>
                <li>{t(locale, "about.faq.tdhMeasuresAlignment")}</li>
                <li>{t(locale, "about.faq.repAndNicBuildTrust")}</li>
                <li>{t(locale, "about.faq.wavesEnableCoordination")}</li>
                <li>{t(locale, "about.faq.decisionsTriggerOutcomes")}</li>
              </ul>
              <p>{t(locale, "about.faq.newGlobalCoordinationLayer")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whatAreGradientsHeading")}>
              <p>
                {t(locale, "about.faq.gradientsCollectionOverview", {
                  releaseDate: formatUtcDate(
                    getMessageLocale(
                      locale,
                      "about.faq.gradientsCollectionOverview"
                    ),
                    Date.UTC(2021, 9, 1),
                    { month: "long", year: "numeric" }
                  ),
                })}
              </p>
              <p>{t(locale, "about.faq.gradientsNotRelatedToMemes")}</p>
              <p>{t(locale, "about.faq.gradientHolderBenefits")}</p>
              <NftPurchasingGate>
                <p>
                  {tRich(locale, "about.faq.gradientsSecondaryMarketLink", {
                    link1: (
                      <Fragment key="link1">
                        <a
                          href="https://opensea.io/collection/6529-gradient"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t(locale, "about.faq.link.gradients")}
                        </a>
                      </Fragment>
                    ),
                  })}
                </p>
              </NftPurchasingGate>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whatIsNextGenHeading")}>
              <p>{t(locale, "about.faq.nextGenPlatformOverview")}</p>
              <p>{t(locale, "about.faq.nextGenCoreContract")}</p>
              <p>{t(locale, "about.faq.noFixedDropSchedule")}</p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whatAreReMemesHeading")}>
              <p>{t(locale, "about.faq.reMemesCommunityDerivatives")}</p>
              <p>
                {tRich(locale, "about.faq.submitAndExploreReMemes", {
                  link1: (
                    <Fragment key="link1">
                      <Link href="/rememes">
                        {t(locale, "about.faq.reMemesPlatformLinkText")}
                      </Link>
                    </Fragment>
                  ),
                })}
              </p>
            </FAQQuestion>

            <FAQQuestion title={t(locale, "about.faq.whatIsMemeLabHeading")}>
              <p>{t(locale, "about.faq.memeLabContractDescription")}</p>
              <p>
                {tRich(locale, "about.faq.collectionDropSchedule", {
                  link1: (
                    <Fragment key="link1">
                      <a
                        href="https://x.com/6529collections"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t(locale, "about.faq.collectionsXAccount")}
                      </a>
                    </Fragment>
                  ),
                })}
              </p>
              <p>{t(locale, "about.faq.dropEconomicsByArtist")}</p>
            </FAQQuestion>
          </ul>
        </section>

        <FAQEditorialSection
          headingId="faq-bonus-track-heading"
          title={t(locale, "about.faq.bonusTrack")}
        >
          <p>
            {tRich(locale, "about.faq.memesOutsideBookIntroduction", {
              part1: (
                <Fragment key="part1">
                  <em>{t(locale, "about.faq.memesOutsideBookTitle")}</em>
                </Fragment>
              ),
            })}
          </p>
          <p>
            {tRich(locale, "about.faq.memesOutsideBookDownload", {
              link1: (
                <Fragment key="link1">
                  <a
                    href="https://media.6529.io/arweave/HRGsv6tXpKx-yUPD8j7zi8Vz8-ILZr378oNDYemST0E"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t(locale, "about.faq.memesOutsideBookTitle")}
                  </a>
                </Fragment>
              ),
            })}
          </p>
        </FAQEditorialSection>

        <FAQEditorialSection
          headingId="what-is-a-wallet-heading"
          id="what-is-a-wallet"
          title={t(locale, "about.faq.whatIsAWallet")}
        >
          <h3>{t(locale, "about.faq.whatIsACryptoWallet")}</h3>
          <p>{t(locale, "about.faq.cryptoWalletDefinition")}</p>

          <h3>{t(locale, "about.faq.howDoesItWork")}</h3>
          <p>{t(locale, "about.faq.walletPrivateKeys")}</p>

          <h3>{t(locale, "about.faq.typesOfWallets")}</h3>
          <p>{t(locale, "about.faq.walletCategories")}</p>

          <h3>{t(locale, "about.faq.hotWallets")}</h3>
          <p>{t(locale, "about.faq.hotWalletsExplanation")}</p>
          <p>{t(locale, "about.faq.popularHotWallets")}</p>
          <ul>
            <li>
              {tRich(locale, "about.faq.metamaskWalletDescription", {
                part1: (
                  <Fragment key="part1">
                    <strong>{t(locale, "about.faq.metaMaskLabel")}</strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href="https://metamask.io"
                      target="_blank"
                      rel="noreferrer"
                    >
                      metamask.io.
                    </a>
                  </Fragment>
                ),
              })}
            </li>
            <li>
              {tRich(locale, "about.faq.rabbyWalletDescription", {
                part1: (
                  <Fragment key="part1">
                    <strong>{t(locale, "about.faq.rabbyWalletLabel")}</strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a href="https://rabby.io" target="_blank" rel="noreferrer">
                      rabby.io.
                    </a>
                  </Fragment>
                ),
              })}
            </li>
            <li>
              {tRich(locale, "about.faq.coinbaseWalletDescriptionDetails", {
                part1: (
                  <Fragment key="part1">
                    <strong>
                      {t(locale, "about.faq.coinbaseWalletLabel")}
                    </strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href="https://wallet.coinbase.com"
                      target="_blank"
                      rel="noreferrer"
                    >
                      wallet.coinbase.com.
                    </a>
                  </Fragment>
                ),
              })}
            </li>
            <li>
              {tRich(locale, "about.faq.coinbaseWalletDescription", {
                part1: (
                  <Fragment key="part1">
                    <strong>{t(locale, "about.faq.rainbowWalletLabel")}</strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href="https://rainbow.me"
                      target="_blank"
                      rel="noreferrer"
                    >
                      rainbow.me.
                    </a>
                  </Fragment>
                ),
              })}
            </li>
            <li>
              {tRich(locale, "about.faq.trustWalletDescription", {
                part1: (
                  <Fragment key="part1">
                    <strong>{t(locale, "about.faq.trustWalletLabel")}</strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href="https://trustwallet.com"
                      target="_blank"
                      rel="noreferrer"
                    >
                      trustwallet.com.
                    </a>
                  </Fragment>
                ),
              })}
            </li>
          </ul>

          <h3>{t(locale, "about.faq.coldWallets")}</h3>
          <p>{t(locale, "about.faq.coldWalletsDetails")}</p>
          <p>{t(locale, "about.faq.popularColdWallets")}</p>
          <ul>
            <li>
              {tRich(locale, "about.faq.ledgerDescription", {
                part1: (
                  <Fragment key="part1">
                    <strong>{t(locale, "about.faq.ledgerLabel")}</strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href="https://ledger.com"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t(locale, "about.faq.ledgerPrice")}
                    </a>
                  </Fragment>
                ),
              })}
            </li>
            <li>
              {tRich(locale, "about.faq.trezorDescription", {
                part1: (
                  <Fragment key="part1">
                    <strong>{t(locale, "about.faq.trezorLabel")}</strong>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href="https://trezor.io"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t(locale, "about.faq.trezorPrice")}
                    </a>
                  </Fragment>
                ),
              })}
            </li>
          </ul>

          <h3>{t(locale, "about.faq.importantSecurityTips")}</h3>
          <ul>
            <li>{t(locale, "about.faq.neverShareSeedOrKey")}</li>
            <li>{t(locale, "about.faq.neverEnterSeedOnline")}</li>
            <li>{t(locale, "about.faq.downloadWalletsFromOfficialSites")}</li>
            <li>
              {t(locale, "about.faq.doubleCheckUrlsBeforeConnectingWallet")}
            </li>
            <li>
              {t(locale, "about.faq.useBurnerWalletForUntrustedPlatforms")}
            </li>
          </ul>
        </FAQEditorialSection>
      </div>
    </article>
  );
}

function FAQQuestion({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <li className={`${FAQ_EDITORIAL_SECTION_CLASS} first:tw-border-t-0`}>
      <div className="lg:tw-sticky lg:tw-top-28">
        <h2 className={FAQ_QUESTION_HEADING_CLASS}>{title}</h2>
      </div>
      <div className={FAQ_EDITORIAL_BODY_CLASS}>{children}</div>
    </li>
  );
}

function FAQEditorialSection({
  children,
  headingId,
  id,
  title,
}: {
  readonly children: ReactNode;
  readonly headingId: string;
  readonly id?: string;
  readonly title: string;
}) {
  return (
    <section
      aria-labelledby={headingId}
      className={`${FAQ_EDITORIAL_SECTION_CLASS} ${id ? "tw-scroll-mt-24 focus:tw-outline-none" : ""}`}
      id={id}
      tabIndex={id ? -1 : undefined}
    >
      <div className="lg:tw-sticky lg:tw-top-28">
        <h2 className={FAQ_QUESTION_HEADING_CLASS} id={headingId}>
          {title}
        </h2>
      </div>
      <div className={FAQ_EDITORIAL_BODY_CLASS}>{children}</div>
    </section>
  );
}
