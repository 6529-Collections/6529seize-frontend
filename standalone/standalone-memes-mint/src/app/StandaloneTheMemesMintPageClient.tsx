"use client";

import TheMemesMint from "@/components/the-memes/TheMemesMint";
import { useTitle } from "@/contexts/TitleContext";
import { useNowMinting } from "@/hooks/useNowMinting";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";
import styles from "@/styles/Home.module.css";
import { useEffect } from "react";

const MINT_STATUS_CARD_CLASS =
  "tw-flex tw-aspect-square tw-w-full tw-max-w-[20rem] tw-flex-col tw-items-center tw-justify-center tw-gap-3 tw-rounded-2xl tw-border tw-border-iron-700/35 tw-bg-[#1a1a1a] tw-px-5 tw-py-6 tw-text-center tw-shadow-[0_0_0_1px_rgba(255,255,255,0.03)]";

function MintStatusCard({
  title,
  detail,
  alert = false,
}: {
  readonly title: string;
  readonly detail: string;
  readonly alert?: boolean;
}) {
  return (
    <section
      {...(alert ? ({ role: "alert", "aria-live": "assertive" } as const) : {})}
      className={
        alert
          ? `${MINT_STATUS_CARD_CLASS} tw-overflow-y-auto`
          : MINT_STATUS_CARD_CLASS
      }
    >
      <img
        src="/6529.svg"
        alt=""
        width={50}
        height={50}
        className="tw-h-10 tw-w-auto tw-shrink-0 tw-opacity-95"
      />
      <h1 className="tw-text-lg tw-font-bold tw-leading-snug tw-text-iron-50">
        {title}
      </h1>
      <p className="tw-mb-0 tw-max-w-full tw-break-words tw-font-mono tw-text-sm tw-leading-relaxed tw-text-iron-400">
        {detail}
      </p>
    </section>
  );
}

function LoadingState({ label }: { readonly label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="tw-flex tw-items-center tw-justify-center"
      style={{
        perspective: "1000px",
        perspectiveOrigin: "center",
      }}
    >
      <div
        className="tw-inline-block tw-animate-spin-y tw-will-change-transform"
        style={{ transformStyle: "preserve-3d" }}
      >
        <img
          src="/6529.svg"
          alt={label}
          className="tw-block tw-h-44 tw-max-h-none tw-w-44 tw-max-w-none"
        />
      </div>
    </div>
  );
}

export default function StandaloneTheMemesMintPageClient() {
  const locale = useBrowserLocale();
  const { nft, isFetching, isLoading, isFetched, error } = useNowMinting();
  const { setTitle } = useTitle();

  // Until the mint loads (TheMemesMint then sets its own backup title), keep
  // the backup label in the tab instead of the default 6529.io title.
  useEffect(() => {
    if (!nft) {
      setTitle(t(locale, "standaloneMint.meta.title"));
    }
  }, [locale, nft, setTitle]);
  let content = null;

  if (nft) {
    content = <TheMemesMint nft={nft} standalone />;
  } else if (error) {
    content = (
      <div className="tailwind-scope tw-flex tw-min-h-screen tw-items-center tw-justify-center tw-bg-[#111111] tw-px-6 tw-py-12">
        <MintStatusCard
          title={t(locale, "artBrowse.standaloneMintError")}
          alert
          detail={
            error instanceof Error
              ? error.message
              : t(locale, "artBrowse.mintInfoFetchError")
          }
        />
      </div>
    );
  } else if (isLoading || isFetching) {
    content = (
      <div className="tailwind-scope tw-flex tw-min-h-screen tw-items-center tw-justify-center tw-bg-[#111111] tw-px-6 tw-py-12">
        <LoadingState label={t(locale, "artBrowse.standaloneMintLoading")} />
      </div>
    );
  } else if (isFetched) {
    content = (
      <div className="tailwind-scope tw-flex tw-min-h-screen tw-items-center tw-justify-center tw-bg-[#111111] tw-px-6 tw-py-12">
        <MintStatusCard
          title={t(locale, "artBrowse.noMintInfoFound")}
          detail={t(locale, "artBrowse.standaloneMintEmptyDetail")}
        />
      </div>
    );
  }

  return <main className={styles["main"]}>{content}</main>;
}
