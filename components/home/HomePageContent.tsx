"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { isDesktopApp } from "@/helpers/desktop-shell";
import { watchHomeIndicators } from "./watchHomeIndicators";
import { ErrorBoundary } from "react-error-boundary";
import { useHasHydrated } from "@/hooks/useHasHydrated";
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
  () => import("./explore-waves/HomeExploreWavesSection"),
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
  const hasHydrated = useHasHydrated();
  const showNewcomer = !hasHydrated || !hasValidWalletAuth;
  const mintStatus = useNowMintingStatus();
  const { rootRef, onClickCapture } = useHomepageTracking(hasValidWalletAuth);
  // The server renders the newcomer content for everyone. While sign-in is
  // still being checked, memberStartup hides it from browsers with a stored
  // session, so members never see it.
  const newcomerContentState =
    !hasHydrated ||
    connectionState === "initializing" ||
    connectionState === "connecting"
      ? "pending"
      : "ready";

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
      <HeroHeader>
        {showNewcomer && (
          <div data-newcomer-content={newcomerContentState}>
            <HomeNewcomerIntro />
          </div>
        )}
      </HeroHeader>
      <LatestDropSection initialDrop={initialDrop} mintStatus={mintStatus} />
      {showNewcomer && (
        <div data-newcomer-content={newcomerContentState}>
          <HomeHowToStart />
        </div>
      )}
      <HomePageTextSection />
      <NextMintLeadingSection />
      <ErrorBoundary fallback={null}>
        <ExploreWavesSection />
      </ErrorBoundary>
    </div>
  );
}
