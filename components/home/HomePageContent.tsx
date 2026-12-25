"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { isDesktopApp } from "@/helpers/desktop-shell";
import { watchHomeIndicators } from "./watchHomeIndicators";
import { ErrorBoundary } from "react-error-boundary";
import { useNowMintingStatus } from "@/hooks/useNowMintingStatus";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import HomeHowToStart from "@/components/home/newcomer/HomeHowToStart";
import HomePageTextSection from "@/components/home/HomePageTextSection";
import HomeNewcomerIntro from "@/components/home/newcomer/HomeNewcomerIntro";
import { NextMintLeadingSection } from "@/components/home/next-mint-leading/NextMintLeadingSection";
import { HeroHeader } from "./hero";
import { LatestDropSection } from "./now-minting";
import { useHomepageTracking } from "./useHomepageTracking";
import { MemesMintingRootsProvider } from "@/contexts/MemesMintingRootsContext";

import type { HomeDropSelection } from "./now-minting/homeDropSelection";

const ExploreWavesSection = dynamic(
  () =>
    import("./explore-waves/ExploreWavesSection").then(
      (module) => module.ExploreWavesSection
    ),
  { ssr: false }
);

interface HomePageContentProps {
  readonly initialDrop: HomeDropSelection | null;
}

export default function HomePageContent({ initialDrop }: HomePageContentProps) {
  return (
    <MemesMintingRootsProvider>
      <HomePageSections initialDrop={initialDrop} />
    </MemesMintingRootsProvider>
  );
}

function HomePageSections({ initialDrop }: HomePageContentProps) {
  const { connectionState, hasValidWalletAuth } = useSeizeConnectContext();
  const mintStatus = useNowMintingStatus();
  const { rootRef, onClickCapture } = useHomepageTracking(hasValidWalletAuth);
  const showNewcomerIntro =
    connectionState !== "initializing" &&
    connectionState !== "connecting" &&
    !hasValidWalletAuth;

  useEffect(() => {
    if (isDesktopApp() && rootRef.current) {
      return watchHomeIndicators(rootRef.current);
    }
    return undefined;
  }, [rootRef]);

  return (
    <div
      ref={rootRef}
      onClickCapture={onClickCapture}
      onAuxClickCapture={onClickCapture}
      className="tw-overflow-x-hidden tw-border-y-0 tw-border-l-0 tw-border-r tw-border-solid tw-border-iron-800"
    >
      <HeroHeader>{showNewcomerIntro && <HomeNewcomerIntro />}</HeroHeader>
      <LatestDropSection initialDrop={initialDrop} mintStatus={mintStatus} />
      {showNewcomerIntro && <HomeHowToStart />}
      <HomePageTextSection />
      <NextMintLeadingSection />
      <ErrorBoundary fallback={null}>
        <ExploreWavesSection />
      </ErrorBoundary>
    </div>
  );
}
