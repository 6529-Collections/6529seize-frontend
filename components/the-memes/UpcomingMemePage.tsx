import { MemeCalendarOverviewNextMint } from "@/components/meme-calendar/MemeCalendarOverview";
import {
  getCanonicalNextMintNumber,
  MAX_MODELED_MINT_NUMBER,
} from "@/components/meme-calendar/meme-calendar.helpers";
import LatestDropNextMintSubscribe from "@/components/home/now-minting/LatestDropNextMintSubscribe";
import LatestDropNextMintPanelSkeleton from "@/components/home/now-minting/LatestDropNextMintPanelSkeleton";
import { isValidMemeCardId } from "@/components/memes/drops/MainStageMemeCardLink";
import { useNextMintDrop } from "@/hooks/useNextMintDrop";
import NotFound from "@/components/not-found/NotFound";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import dynamic from "next/dynamic";
import { type ReactNode, useSyncExternalStore } from "react";

const LatestDropNextMintPanel = dynamic(
  () => import("@/components/home/now-minting/LatestDropNextMintPanel"),
  { loading: LatestDropNextMintPanelSkeleton }
);

const subscribeToClientRender = () => () => {};
const getClientRenderSnapshot = () => true;
const getServerRenderSnapshot = () => false;

function UpcomingMemeLayout({
  children,
  id,
  locale,
}: {
  readonly children: ReactNode;
  readonly id: number;
  readonly locale: SupportedLocale;
}) {
  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-gap-4">
      {children}
      <MemeCalendarOverviewNextMint displayTz="local" id={id} locale={locale} />
    </div>
  );
}

function GenericUpcomingMemePage({
  id,
  locale,
}: {
  readonly id: number;
  readonly locale: SupportedLocale;
}) {
  return (
    <UpcomingMemeLayout id={id} locale={locale}>
      <LatestDropNextMintSubscribe tokenId={id} />
    </UpcomingMemeLayout>
  );
}

function CanonicalUpcomingMemePage({
  id,
  locale,
}: {
  readonly id: number;
  readonly locale: SupportedLocale;
}) {
  const {
    nextMint,
    waveId,
    isFetching: isNextMintFetching,
    isSettingsLoaded,
  } = useNextMintDrop();

  const isNextMintReady = isSettingsLoaded && (!waveId || !isNextMintFetching);
  const mappedMemeCardId = nextMint?.submission_context?.meme_card_id;
  const normalizedMemeCardId = Number(mappedMemeCardId);
  const isMatchingRevealedDrop =
    !!nextMint &&
    isValidMemeCardId(normalizedMemeCardId) &&
    normalizedMemeCardId === id;

  if (!isNextMintReady) {
    return (
      <UpcomingMemeLayout id={id} locale={locale}>
        <LatestDropNextMintPanelSkeleton />
      </UpcomingMemeLayout>
    );
  }

  if (isMatchingRevealedDrop && nextMint) {
    return (
      <UpcomingMemeLayout id={id} locale={locale}>
        <LatestDropNextMintPanel
          drop={nextMint}
          linkMemeCard={false}
          locale={locale}
        />
      </UpcomingMemeLayout>
    );
  }

  return (
    <UpcomingMemeLayout id={id} locale={locale}>
      <LatestDropNextMintSubscribe tokenId={id} />
    </UpcomingMemeLayout>
  );
}

export default function UpcomingMemePage({
  id,
  locale = DEFAULT_LOCALE,
  showRevealedDrop = true,
}: {
  readonly id: string;
  readonly locale?: SupportedLocale;
  readonly showRevealedDrop?: boolean;
}) {
  const numId = Number(id);
  const isClientHydrated = useSyncExternalStore(
    subscribeToClientRender,
    getClientRenderSnapshot,
    getServerRenderSnapshot
  );
  if (!Number.isSafeInteger(numId) || numId < 1) {
    return <NotFound label="MEME" />;
  }
  if (numId > MAX_MODELED_MINT_NUMBER) {
    return (
      <div className="tw-mt-6 tw-rounded-2xl tw-bg-iron-950 tw-p-5 tw-ring-1 tw-ring-iron-800">
        <p className="tw-mb-2 tw-text-sm tw-font-semibold tw-text-primary-400">
          {t(locale, "memeCalendar.overview.nextMint.heading.upcoming")}
        </p>
        <h2 className="tw-m-0 tw-text-2xl tw-font-bold">
          {t(locale, "theMemes.detail.heading.card", {
            tokenId: formatInteger(locale, numId),
          })}
        </h2>
      </div>
    );
  }

  const content =
    showRevealedDrop &&
    isClientHydrated &&
    numId === getCanonicalNextMintNumber() ? (
      <CanonicalUpcomingMemePage id={numId} locale={locale} />
    ) : (
      <GenericUpcomingMemePage id={numId} locale={locale} />
    );

  return <div className="tw-mt-6">{content}</div>;
}
