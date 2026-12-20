"use client";

import "@/i18n/namespaces/nextgen-gallery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import Link from "next/link";
import type { ReactNode } from "react";

const LIST_CLASSES =
  "tw-my-4 tw-list-disc tw-space-y-2 tw-pl-6 tw-text-sm tw-leading-6 tw-text-iron-300 sm:tw-text-base sm:tw-leading-7";

function AboutSection({
  children,
  title,
}: Readonly<{ children: ReactNode; title: string }>) {
  return (
    <section className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-7 first:tw-border-t-0 sm:tw-py-8">
      <h2 className="tw-mb-4 tw-text-lg tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-xl">
        {title}
      </h2>
      <div className="[&_p:last-child]:tw-mb-0 [&_p]:tw-mb-4 [&_p]:tw-text-sm [&_p]:tw-leading-6 [&_p]:tw-text-iron-300 sm:[&_p]:tw-text-base sm:[&_p]:tw-leading-7">
        {children}
      </div>
    </section>
  );
}

export default function NextGenAbout() {
  const locale = useBrowserLocale();

  return (
    <article className="tw-w-full tw-py-6 sm:tw-py-8">
      <header className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-px-5 tw-py-6 tw-shadow-lg sm:tw-px-7 sm:tw-py-8">
        <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-3xl">
          {t(locale, "nextgen.about.title")}
        </h1>
        <div className="tw-mt-5 [&_p:last-child]:tw-mb-0 [&_p]:tw-mb-4 [&_p]:tw-text-sm [&_p]:tw-leading-6 [&_p]:tw-text-iron-300 sm:[&_p]:tw-text-base sm:[&_p]:tw-leading-7">
          <p>
            NextGen is an on-chain generative art NFT contract. It is also a
            tool to support the ambitious aspirations of the 6529 community in
            the areas of art experimentation and decentralized social
            organization.
          </p>
          <p>{t(locale, "nextgenGallery.thesisNftPopularization")}</p>
          <p>
            We believe that the classic values of liberal democracies such as
            human rights and public goods / commons should apply in the digital
            domain also and that it is important that the digital domain is not
            exclusively corporate-led.
          </p>
          <p>{t(locale, "nextgenGallery.openMetaverseTerminology")}</p>
          <p>
            Whatever it is called, the desired end-state is 100,000 or 1M or 10M
            or 100M people organizing some meaningful part of their societal
            activities through decentralized systems (blockchains and smart
            contracts). This is what we are trying to build and NextGen is
            another piece of the infrastructure we consider important for this
            mission.
          </p>
        </div>
      </header>

      <div className="tw-mt-6 tw-w-full">
        <AboutSection
          title={t(locale, "nextgen.about.sections.overallApproach")}
        >
          <p>{t(locale, "nextgenGallery.nextgenContractStructure")}</p>
          <ul className={LIST_CLASSES}>
            <li>{t(locale, "nextgenGallery.coreContractTokenSpaces")}</li>
            <li>{t(locale, "nextgenGallery.onChainScriptAndSeedStorage")}</li>
            <li>{t(locale, "nextgenGallery.randomizedTraitsAtMint")}</li>
          </ul>
          <p>{t(locale, "nextgenGallery.about.structureIntro")}</p>
        </AboutSection>

        <AboutSection
          title={t(locale, "nextgen.about.sections.nativeAllowlists")}
        >
          <p>
            We believe that allowlists are the best approach for most in-demand
            mints. They support fairness and transparency in minting
            allocations, reduce gas costs, and permit both artists and projects
            to remain in control of their mint price and distribution approach.
          </p>
          <p>{t(locale, "nextgenGallery.nativeAllowlistPhases")}</p>
        </AboutSection>

        <AboutSection
          title={t(locale, "nextgen.about.sections.nativeDelegation")}
        >
          <p>
            We have been a leading voice for wallet safety for a long time and
            design all our systems to encourage 6529 collectors and community
            members to use safe practices when interacting with our website and
            smart contracts.
          </p>
          <p>{t(locale, "nextgenGallery.nftDelegationLaunch")}</p>
          <p>{t(locale, "nextgenGallery.nextgenNativeDelegationMint")}</p>
        </AboutSection>

        <AboutSection
          title={t(locale, "nextgen.about.sections.personalization")}
        >
          <p>
            The classic approach to a generative mint is that the algorithm is
            fully randomly (or pseudo-randomly, to be precise) determined at the
            time of mint. This is a good practice and we are supportive of it.
          </p>
          <p>{t(locale, "nextgenGallery.addressInfluencedOutputUsecases")}</p>
          <p>{t(locale, "nextgenGallery.about.examplesIntro")}</p>
          <ul className={LIST_CLASSES}>
            <li>{t(locale, "nextgenGallery.pebblesCollectorProvenance")}</li>
            <li>
              {t(locale, "nextgenGallery.unicNicosiaCertificatesExample")}
            </li>
          </ul>
          <p>{t(locale, "nextgenGallery.about.unexploredBelief")}</p>
        </AboutSection>

        <AboutSection title={t(locale, "nextgen.about.sections.extraOnChain")}>
          <p>{t(locale, "nextgenGallery.offChainMetadataInteroperability")}</p>
          <p>{t(locale, "nextgenGallery.transitionToOnChainMetadata")}</p>
          <p>{t(locale, "nextgenGallery.onChainComposabilityBenefits")}</p>
          <p>{t(locale, "nextgenGallery.personalizedOnChainDataInterest")}</p>
          <p>{t(locale, "nextgenGallery.onChainArtOracles")}</p>
        </AboutSection>

        <AboutSection
          title={t(locale, "nextgen.about.sections.artistProvenance")}
        >
          <p>
            {t(
              locale,
              "nextgenGallery.nextGenArtistCryptographicSignatureDescription"
            )}
          </p>
          <p>
            {t(
              locale,
              "nextgenGallery.nextGenIdentityAssuranceLongevityDescription"
            )}
          </p>
        </AboutSection>

        <AboutSection title={t(locale, "nextgen.about.sections.randomization")}>
          <p>{t(locale, "nextgenGallery.about.randomizationMethods")}</p>
          <p>
            Strictly speaking, all commonly used randomization methods are,
            scientifically speaking, pseudorandom methods but the differences
            have no practical effect in this context. For the purposes for which
            they are used for, they are effectively random.
          </p>
        </AboutSection>

        <AboutSection title={t(locale, "nextgen.about.sections.phases")}>
          <p>
            {t(locale, "nextgenGallery.nextGenMintingApproachesDescription")}
          </p>
        </AboutSection>

        <AboutSection title={t(locale, "nextgen.about.sections.mintingSales")}>
          <p>{t(locale, "nextgenGallery.nextGenMintingSalesModelsSupport")}</p>
          <ul className={LIST_CLASSES}>
            <li>{t(locale, "nextgenGallery.about.airdropsLabel")}</li>
            <li>{t(locale, "nextgenGallery.fixedPriceMintsLabel")}</li>
            <li>{t(locale, "nextgenGallery.phasePricedMintsLabel")}</li>
            <li>{t(locale, "nextgenGallery.linearDescendingAuctionLabel")}</li>
            <li>
              {t(locale, "nextgenGallery.exponentiallyDescendingAuctionLabel")}
            </li>
            <li>{t(locale, "nextgenGallery.linearAscendingMintLabel")}</li>
            <li>{t(locale, "nextgenGallery.burnToMintLabel")}</li>
            <li>{t(locale, "nextgenGallery.swapToMintLabel")}</li>
            <li>{t(locale, "nextgenGallery.mintToAuctionLabel")}</li>
          </ul>
          <p>
            {t(
              locale,
              "nextgenGallery.mintingSalesModelsPhasesCombinationDescription"
            )}
          </p>
        </AboutSection>

        <AboutSection title={t(locale, "nextgen.about.sections.libraries")}>
          <p>
            {t(locale, "nextgenGallery.nextGenOnChainLibrariesDescription")}
          </p>
        </AboutSection>

        <AboutSection
          title={t(locale, "nextgen.about.sections.moreInformation")}
        >
          <p>
            Additional technical information can be found here:{" "}
            <Link
              href="https://seize-io.gitbook.io/nextgen/"
              target="_blank"
              rel="noopener noreferrer"
              className="tw-break-all tw-rounded-sm tw-font-medium tw-text-primary-300 hover:tw-text-primary-300 hover:tw-underline focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            >
              https://seize-io.gitbook.io/nextgen/
            </Link>
          </p>
        </AboutSection>

        <AboutSection
          title={t(locale, "nextgen.about.sections.collectionsModel")}
        >
          <p>{t(locale, "nextgenGallery.about.postGenesisPlan")}</p>
          <p>{t(locale, "nextgenGallery.about.directionIntro")}</p>
          <ul className={LIST_CLASSES}>
            <li>
              {t(locale, "nextgenGallery.nextGenCollectionsShortTermNote")}
              <ul className="tw-mt-2 tw-list-disc tw-space-y-2 tw-pl-6">
                <li>
                  {t(
                    locale,
                    "nextgenGallery.generativeCollectionsWorkDescription"
                  )}
                </li>
                <li>
                  {t(locale, "nextgenGallery.nextGenMintingCadenceDescription")}
                </li>
              </ul>
            </li>
            <li>
              {t(locale, "nextgenGallery.nextGenCollectionCategoriesIntro")}
              <ul className="tw-mt-2 tw-list-disc tw-space-y-2 tw-pl-6">
                <li>
                  {t(
                    locale,
                    "nextgenGallery.about.decentralizationCollections"
                  )}
                </li>
                <li>
                  {t(
                    locale,
                    "nextgenGallery.interoperabilityComposabilityCollectionsLabel"
                  )}
                </li>
                <li>{t(locale, "nextgenGallery.about.unusualCollections")}</li>
              </ul>
            </li>
            <li>{t(locale, "nextgenGallery.about.cc0LicencePreference")}</li>
            <li>
              {t(locale, "nextgenGallery.nextGenContractsLicenseNote")}
              <ul className="tw-mt-2 tw-list-disc tw-space-y-2 tw-pl-6">
                <li>
                  {t(
                    locale,
                    "nextgenGallery.contractDeploymentWelcomeDescription"
                  )}
                </li>
                <li>
                  {t(
                    locale,
                    "nextgenGallery.contractUsagePermissionDescription"
                  )}
                </li>
              </ul>
            </li>
          </ul>
          <p>{t(locale, "nextgenGallery.about.contactInvitation")}</p>
        </AboutSection>
      </div>
    </article>
  );
}
