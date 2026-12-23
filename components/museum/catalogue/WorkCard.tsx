import {
  museumText,
  museumNames,
} from "@/components/museum/catalogue/museumText";
import Link from "next/link";
import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueWork } from "@/lib/museum/catalogue/types";
import { ArtworkViewer } from "./ArtworkViewer";
import { captionDate } from "./captionDate";
import { cardLiveUrl } from "./liveFrame";
import { LiveThumbnail } from "./LiveThumbnail";
import { PathLine } from "./PathLine";
import { StatusLabel } from "./StatusLabel";

/** The focus ring goes round the whole card, which the link covers. */
const CARD_FOCUS =
  "focus-visible:tw-outline-none focus-visible:after:tw-ring-2 focus-visible:after:tw-ring-primary-400 focus-visible:after:tw-ring-offset-4 focus-visible:after:tw-ring-offset-black";

/**
 * The link's layer over the whole card, image included, so a click anywhere
 * on the card opens the work. It sits above the thumbnail (z-10); the
 * thumbnail's own controls (a live work's Pause, Try again) sit above it.
 */
const CARD_COVER =
  "after:tw-absolute after:tw-inset-0 after:tw-z-10 after:tw-rounded-sm after:tw-content-['']";

interface WorkCardProps {
  readonly work: CatalogueWork;
  /** Show the one-line path ("Gift, voted for by the 6529 Network; 45 voters took part"). */
  readonly showPath?: boolean;
  readonly headingLevel?: 2 | 3 | 4;
  /** Fetch the thumbnail at once instead of when it scrolls near. */
  readonly priority?: boolean;
}

type CaptionWork = Pick<CatalogueWork, "artists" | "title" | "date">;

function artistNames(work: CaptionWork): string | null {
  if (work.artists.length === 0) return null;
  return formatList(
    DEFAULT_LOCALE,
    work.artists.map((artist) => artist.label)
  );
}

/** "Artist, Title, date" as plain text, for accessible names. */
export function workCaptionText(work: CaptionWork): string {
  return [artistNames(work), work.title, captionDate(work)]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");
}

/** The caption: Artist, *Title*, date (the date only when the records set it). */
function WorkCaption({ work }: Readonly<{ work: CaptionWork }>) {
  const artists = work.artists.map((artist) => artist.label);
  const date = captionDate(work);
  return (
    <>
      {artists.length === 0 ? null : <>{museumNames(artists)}, </>}
      <i>{work.title}</i>
      {date === null ? null : `, ${date}`}
    </>
  );
}

/**
 * In the image's place, for a work whose records publish no image and no
 * running version: a plain sentence saying so, worded the same on the card
 * and on the work page.
 */
export function NoImage({ size }: Readonly<{ size: "card" | "hero" }>) {
  const card = size === "card";
  return (
    <div
      className={
        card
          ? "tw-flex tw-aspect-square tw-w-full tw-items-center tw-justify-center tw-bg-iron-950 tw-p-3 sm:tw-p-5"
          : "tw-mx-auto tw-flex tw-aspect-[4/3] tw-w-full tw-max-w-2xl tw-items-center tw-justify-center tw-rounded-sm tw-bg-iron-950 tw-p-8 tw-ring-1 tw-ring-iron-800"
      }
    >
      <p
        className={`tw-m-0 tw-max-w-xs tw-text-center tw-text-iron-400 ${card ? "tw-text-xs tw-leading-5 sm:tw-text-sm sm:tw-leading-6" : "tw-text-base tw-leading-7"}`}
      >
        {museumText("museum.catalogue.shell.noImage")}
      </p>
    </div>
  );
}

/**
 * A work's square thumbnail: its verified still; for a generative work with
 * no still, its generator (or the generator page it plays) running in a
 * sandboxed frame that takes no input.
 * Card links carry the work's name, so the frame is hidden from assistive
 * technology.
 */
function WorkThumbnail({
  work,
  priority = false,
}: Readonly<{
  work: Pick<
    CatalogueWork,
    "image" | "liveView" | "playable" | "artists" | "title" | "date"
  >;
  priority?: boolean;
}>) {
  if (work.image !== null) {
    return (
      <ArtworkViewer
        image={work.image}
        caption={workCaptionText(work)}
        size="card"
        priority={priority}
      />
    );
  }
  const live = cardLiveUrl(work);
  if (live !== null) {
    return <LiveThumbnail src={live} caption={workCaptionText(work)} />;
  }
  return <NoImage size="card" />;
}

/**
 * A work's thumbnail that opens its page, for a list of thumbnails without
 * captions (an acquisition's works on the Acquisitions index). The link is
 * named by the work's caption.
 */
export function WorkThumbnailLink({
  work,
}: Readonly<{
  work: Pick<
    CatalogueWork,
    "href" | "image" | "liveView" | "playable" | "artists" | "title" | "date"
  >;
}>) {
  return (
    <div className="tw-relative">
      <WorkThumbnail work={work} />
      <Link
        href={work.href}
        prefetch={false}
        aria-label={workCaptionText(work)}
        className="tw-absolute tw-inset-0 tw-z-10 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
      />
    </div>
  );
}

/**
 * A work in a grid: thumbnail, caption, status word and, when asked, the
 * one line on how it came. The whole card is one link to the work.
 */
export function WorkCard({
  work,
  showPath = false,
  headingLevel = 3,
  priority = false,
}: WorkCardProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <article className="tw-group tw-relative tw-flex tw-min-w-0 tw-flex-col tw-gap-3">
      <div className="tw-overflow-hidden tw-rounded-sm tw-bg-iron-950 tw-ring-1 tw-ring-iron-800 tw-transition-[box-shadow] tw-duration-150 group-hover:tw-ring-iron-500 motion-reduce:tw-transition-none">
        <WorkThumbnail work={work} priority={priority} />
      </div>
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
        <Heading className="tw-m-0 tw-text-sm tw-font-normal tw-leading-6 tw-text-iron-100">
          <Link
            href={work.href}
            prefetch={false}
            className={`tw-break-words tw-text-iron-100 tw-no-underline ${CARD_COVER} group-hover:tw-text-white group-hover:tw-underline group-hover:tw-decoration-iron-500 group-hover:tw-underline-offset-4 ${CARD_FOCUS}`}
          >
            <WorkCaption work={work} />
          </Link>
        </Heading>
        {work.status === null &&
        !(showPath && work.pathFact !== null) ? null : (
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1">
            {work.status === null ? null : (
              <StatusLabel
                status={work.status}
                className="tw-min-w-0 tw-max-w-full !tw-whitespace-normal [overflow-wrap:anywhere]"
              />
            )}
            {showPath && work.pathFact !== null ? (
              <PathLine fact={work.pathFact} />
            ) : null}
          </div>
        )}
      </div>
    </article>
  );
}
