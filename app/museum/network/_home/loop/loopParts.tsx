"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { shortenValue } from "@/components/museum/catalogue/explorer";
import { useVerifiedImage } from "@/components/museum/catalogue/verifiedImage";
import { formatDecimalString, formatList } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { weiToEther } from "../homeModel";
import styles from "@/styles/MuseumHomeTour.module.css";
import type { LoopStory } from "../loopModel";

/* Shared parts of the home page's tour: styles, the verified image, a fact row and the loop map. */

/** Stations after the opening: 1 to 7. */
export const STATIONS = 7;

export const FOCUS =
  "focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black";
export const LINK = `tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 hover:tw-text-primary-200 ${FOCUS} focus-visible:tw-rounded-sm`;
/** A work's caption: it keeps the caption's colour and carries a thin accent underline. */
const CAPTION_LINK = `tw-text-iron-200 tw-underline tw-decoration-primary-300/50 tw-decoration-1 tw-underline-offset-4 hover:tw-text-primary-200 ${FOCUS} focus-visible:tw-rounded-sm`;
export const MONO = "tw-font-mono tw-text-[0.8125rem] tw-tabular-nums";
export const LABEL = "tw-text-sm tw-text-iron-400";
export const SMALL_CAPS =
  "tw-text-xs tw-font-medium tw-uppercase tw-tracking-[0.08em] tw-text-iron-400";
/** A plain button drawn as a line box; LINE_BUTTON adds its resting colours. */
export const LINE_BUTTON_BASE = `tw-inline-flex tw-min-h-11 tw-items-center tw-justify-center tw-gap-2 tw-rounded-none tw-border tw-border-solid tw-bg-transparent tw-px-4 tw-text-sm tw-font-medium ${FOCUS}`;
export const LINE_BUTTON = `${LINE_BUTTON_BASE} tw-border-iron-700 tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white`;
export const ICON_BUTTON = `tw-inline-flex tw-size-11 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-none tw-border tw-border-solid tw-p-0 ${FOCUS}`;
export const FADE_IN = "tw-animate-fadeIn motion-reduce:tw-animate-none";

/** True when `maxFractionDigits` decimals give the amount exactly. */
export function etherIsExact(
  wei: string | null,
  maxFractionDigits = 4
): boolean {
  const ether = weiToEther(wei, maxFractionDigits);
  return ether !== null && ether === weiToEther(wei, 18);
}

/**
 * An amount with at most four decimals on a station's face: "3.01 ETH", or
 * "about 0.459 ETH" when four decimals cannot give it exactly. Proof gives
 * it in full (18), the figure the acquisition's page gives.
 */
export function etherText(
  wei: string | null,
  maxFractionDigits = 4,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const ether = weiToEther(wei, maxFractionDigits);
  if (ether === null) return null;
  return t(
    locale,
    etherIsExact(wei, maxFractionDigits)
      ? "museum.catalogue.home.ether"
      : "museum.catalogue.home.etherAbout",
    { amount: formatDecimalString(locale, ether) }
  );
}

export function shortAddress(value: string): string {
  return shortenValue(value, 6, 4);
}

/**
 * The work's image, fetched by CID and checked against its SHA-256 as the
 * Museum's other images are, contained in its frame.
 */
/**
 * How the image is sized: `phones` takes its own proportions below the wide
 * layout and fills its frame on wide screens; `always` keeps its proportions
 * at every width; `fill` always fills its frame (the doors).
 */
type ImageSizing = "phones" | "always" | "fill";

const SIZING_CLASS: Readonly<Record<Exclude<ImageSizing, "fill">, string>> = {
  phones: styles["ratio"] ?? "",
  always: styles["ratioAlways"] ?? "",
};

export function LoopImage({
  story,
  className = "",
  // Centred on phones, where a work narrower than the screen would otherwise
  // leave a strip on one side; at the stage's foot on wide screens.
  position = "tw-object-center lg:tw-object-left-bottom",
  alt = true,
  sizing = "phones",
  maxHeight = "60svh",
}: Readonly<{
  story: LoopStory;
  className?: string;
  position?: string;
  alt?: boolean;
  sizing?: ImageSizing;
  /** The most height the image takes where it keeps its proportions. */
  maxHeight?: string;
}>) {
  const locale = useBrowserLocale();

  const frame = useRef<HTMLDivElement>(null);
  const { state } = useVerifiedImage(story.image.derivatives, frame, {
    eager: true,
  });
  const style =
    sizing === "fill"
      ? undefined
      : ({
          "--tour-image-ratio": String(story.image.aspectRatio ?? 1.5),
          "--tour-image-max": maxHeight,
        } as CSSProperties);
  return (
    <div
      ref={frame}
      style={style}
      className={`tw-relative tw-min-h-0 ${sizing === "fill" ? "" : SIZING_CLASS[sizing]} ${className}`}
    >
      {state.kind === "verified" ? (
        // A verified object URL: next/image cannot load it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={state.url}
          src={state.url}
          alt={alt ? story.image.altText : ""}
          className={`tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain ${position} ${FADE_IN}`}
        />
      ) : null}
      {state.kind === "unavailable" || state.kind === "mismatch" ? (
        <p className="tw-absolute tw-inset-0 tw-m-0 tw-flex tw-items-center tw-justify-center tw-p-4 tw-text-center tw-text-sm tw-text-iron-400">
          {t(
            locale,
            state.kind === "mismatch"
              ? "museum.catalogue.work.viewer.mismatch"
              : "museum.catalogue.work.viewer.unavailable"
          )}
        </p>
      ) : null}
    </div>
  );
}

export function StoryTitle({ story }: Readonly<{ story: LoopStory }>) {
  const locale = useBrowserLocale();
  return (
    <>
      {story.artists.length === 0 ? null : (
        <>{formatList(locale, story.artists)}, </>
      )}
      <i>{story.title}</i>
    </>
  );
}

export function Caption({ story }: Readonly<{ story: LoopStory }>) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-0.5 tw-text-sm tw-leading-6">
      <p className="tw-m-0 tw-text-iron-300">
        <Link href={story.href} className={CAPTION_LINK}>
          <StoryTitle story={story} />
          {story.date === null ? null : <>, {story.date}</>}
        </Link>
      </p>
      {story.creditLine === null ? null : (
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {story.creditLine}
        </p>
      )}
    </div>
  );
}

export function Row({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="tw-flex tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-2 lg:tw-py-2.5">
      <dt className={LABEL}>{label}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-truncate tw-text-right tw-text-sm tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

export function LoopMap({
  station,
  size,
}: Readonly<{ station: number; size: number }>) {
  const radius = size / 2 - (size > 60 ? 10 : 5);
  const centre = size / 2;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="tw-shrink-0"
    >
      <circle
        cx={centre}
        cy={centre}
        r={radius}
        fill="none"
        strokeWidth={1}
        className="tw-stroke-iron-700"
      />
      {Array.from({ length: STATIONS }, (_, index) => {
        const angle = -Math.PI / 2 + (index * 2 * Math.PI) / STATIONS;
        const current = index === station - 1;
        const seen = index < station - 1;
        const big = size > 60;
        let tone = "tw-fill-iron-700";
        if (current) tone = "tw-fill-primary-300";
        else if (seen) tone = "tw-fill-iron-200";
        return (
          <circle
            key={index}
            cx={centre + radius * Math.cos(angle)}
            cy={centre + radius * Math.sin(angle)}
            r={(current ? 6 : 3.5) * (big ? 1 : 0.7)}
            className={`${tone} tw-transition-[fill] tw-duration-300 motion-reduce:tw-transition-none`}
          />
        );
      })}
    </svg>
  );
}
