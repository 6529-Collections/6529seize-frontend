import {
  museumUnixDay,
  museumLabel,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import { MuseumLabel } from "@/components/museum/catalogue/MuseumLanguage";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ethereumAddressUrl,
  ethereumTransactionUrl,
} from "@/components/museum/catalogue/explorer";
import {
  FOCUS_RING,
  LIST_LINK,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { SquiggleTime } from "../SquiggleValues";
import { SQUIGGLE_CONTRACT } from "@/lib/museum/squiggle/tokenSet";
import { SquiggleImage } from "../SquiggleImage";
import type {
  LoreToken,
  PauseFacts,
  SourceKind,
  SourceText,
} from "./loreModel";

/*
 * The parts the Lore and Snowfro rooms share: a story with its heading,
 * text, quotes, the Squiggles it names and its sources.
 */

export const locale = DEFAULT_LOCALE;

const HEADING =
  "tw-m-0 tw-mb-5 tw-scroll-mt-24 tw-break-words tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

const PROSE =
  "tw-flex tw-flex-col tw-gap-4 tw-text-base tw-leading-7 tw-text-iron-200 sm:tw-text-lg sm:tw-leading-8 [&>p]:tw-m-0";

const KIND_KEYS: Readonly<Record<SourceKind, MessageKey>> = {
  artist: "museum.squiggle.lore.kind.artist",
  artBlocks: "museum.squiggle.lore.kind.artBlocks",
  chain: "museum.squiggle.lore.kind.chain",
  museum: "museum.squiggle.lore.kind.museum",
  press: "museum.squiggle.lore.kind.press",
  community: "museum.squiggle.lore.kind.community",
};

/** A message with links (or other nodes) in its placeholders. */
export function rich(
  key: MessageKey,
  params: Record<string, string | number | ReactNode>
): ReactNode {
  // The parts of one message never reorder, so their places are stable keys.
  return museumText(key, params);
}

export function external(href: string, children: ReactNode) {
  return (
    <a href={href} className={TEXT_LINK} rel="noopener noreferrer">
      {children}
    </a>
  );
}

export function tokenLink(id: number) {
  return (
    <Link href={squiggleRoutes.token(id)} className={TEXT_LINK}>
      {`#${id}`}
    </Link>
  );
}

/** The kind of source a page is, as a small outlined word. */
export function Kind({ kind }: Readonly<{ kind: SourceKind }>) {
  return (
    <span className="tw-mr-2 tw-inline-flex tw-items-center tw-whitespace-nowrap tw-rounded-sm tw-border tw-border-solid tw-border-iron-600 tw-px-1.5 tw-py-px tw-align-[0.1em] tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-[0.08em] tw-text-iron-200">
      {museumText(KIND_KEYS[kind])}
    </span>
  );
}

/** One source line: its kind, then publisher, linked title and date. */
interface SourceEntry {
  readonly key: string;
  readonly kind: SourceKind;
  readonly line: ReactNode;
}

export function textSource(source: SourceText): SourceEntry {
  return {
    key: `${source.key}-${source.kind}`,
    kind: source.kind,
    line: rich(source.line, {
      title: external(source.href, museumText(source.title)),
    }),
  };
}

function chainSource(
  key: string,
  href: string,
  title: ReactNode,
  date: ReactNode
): SourceEntry {
  const link = external(href, title);
  return {
    key,
    kind: "chain",
    line:
      date === null
        ? rich("museum.squiggle.lore.source.chain.lineUndated", { title: link })
        : rich("museum.squiggle.lore.source.chain.line", { title: link, date }),
  };
}

/** The project's description, read from the contract. */
export function descriptionSource(): SourceEntry {
  return chainSource(
    "description",
    `${ethereumAddressUrl(SQUIGGLE_CONTRACT)}#readContract`,
    museumText("museum.squiggle.lore.source.chain.description"),
    null
  );
}

export function pauseSource(pause: PauseFacts): SourceEntry {
  return chainSource(
    "pause",
    ethereumTransactionUrl(pause.transaction),
    museumText("museum.squiggle.lore.source.chain.pause", {
      block: museumInteger(pause.block),
    }),
    <>
      {museumUnixDay(pause.unix)}, <SquiggleTime unix={pause.unix} />
    </>
  );
}

export function mintSource(token: LoreToken): SourceEntry {
  return chainSource(
    `mint-${token.id}`,
    ethereumTransactionUrl(token.mintTransaction),
    museumText("museum.squiggle.lore.source.chain.mint", {
      number: token.id,
      block: museumInteger(token.mintBlock),
    }),
    museumUnixDay(token.mintUnix)
  );
}

function SourceList({
  sources,
}: Readonly<{ sources: readonly SourceEntry[] }>) {
  return (
    <div className="tw-min-w-0 lg:tw-col-start-1">
      <h3 className="tw-m-0 tw-mb-2 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
        {museumText("museum.squiggle.lore.sources")}
      </h3>
      <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0 tw-text-sm tw-leading-6 tw-text-iron-400">
        {sources.map((source) => (
          <li key={source.key} className="tw-min-w-0 tw-break-words">
            <Kind kind={source.kind} />
            {source.line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One Squiggle drawn small, with its number and mint day. */
export function TokenFigure({
  token,
  extra,
}: Readonly<{ token: LoreToken; extra?: ReactNode }>) {
  const type =
    token.spectrum === "Normal"
      ? token.type
      : `${token.type}, ${token.spectrum}`;
  return (
    <li className="tw-min-w-0">
      <figure className="tw-m-0">
        <Link
          href={squiggleRoutes.token(token.id)}
          className={`tw-group tw-block tw-no-underline ${FOCUS_RING}`}
        >
          <SquiggleImage
            hash={token.hash}
            label={museumLabel("museum.squiggle.lore.figure.label", {
              number: token.id,
              type,
            })}
            className="tw-rounded-sm"
          />
          <span className="group-hover:tw-text-primary-200 tw-mt-2 tw-block tw-text-sm tw-font-medium tw-text-primary-300 group-hover:tw-underline">
            {`#${token.id}`}
          </span>
        </Link>
        <figcaption className="tw-text-xs tw-leading-5 tw-text-iron-400">
          {museumText("museum.squiggle.lore.figure.minted", {
            date: museumUnixDay(token.mintUnix),
          })}
          {extra}
        </figcaption>
      </figure>
    </li>
  );
}

/** "In the Collection", to the Museum's work page, under a figure. */
export function CollectionLink({ href }: Readonly<{ href: string }>) {
  return (
    <Link
      href={href}
      className={`${LIST_LINK} tw-flex tw-min-h-11 tw-items-center tw-text-xs`}
    >
      {museumText("museum.squiggle.lore.figure.inCollection")}
    </Link>
  );
}

/** Calderon's words exactly as published, with who said them and where. */
export function Quote({
  text,
  cite,
  href,
}: Readonly<{ text: string; cite: ReactNode; href: string }>) {
  return (
    <figure className="tw-m-0">
      <blockquote
        lang={DEFAULT_LOCALE}
        cite={href}
        className="tw-m-0 tw-border-y-0 tw-border-l-2 tw-border-r-0 tw-border-solid tw-border-iron-500 tw-pl-5 tw-text-iron-50"
      >
        <p className="tw-m-0">{text}</p>
      </blockquote>
      <figcaption className="tw-mt-1.5 tw-pl-5 tw-text-sm tw-leading-6 tw-text-iron-400">
        {cite}
      </figcaption>
    </figure>
  );
}

/** A link to the same subject in another room or view. */
export function CrossLink({
  href,
  children,
}: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <p className="tw-m-0">
      <Link
        href={href}
        className={`hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-text-base tw-font-semibold tw-text-primary-300 tw-no-underline hover:tw-underline hover:tw-underline-offset-4 ${FOCUS_RING}`}
      >
        {children}
        <span aria-hidden="true">→</span>
      </Link>
    </p>
  );
}

/**
 * A story: heading, text, the Squiggles it names, and its sources. From the
 * large breakpoint the Squiggles stand in a column beside the text; from
 * the extra-large one, two or more of them pair up in a wider column, so
 * they do not run far below the text.
 */
export function Story({
  id,
  heading,
  children,
  sources,
  figures = [],
}: Readonly<{
  /** The heading's id, the target of links from the other rooms. */
  id: string;
  heading: ReactNode;
  children: ReactNode;
  sources: readonly SourceEntry[];
  /** The Squiggles the story names, each a keyed `TokenFigure`. */
  figures?: readonly ReactNode[];
}>) {
  const paired = figures.length > 1;
  return (
    <section
      aria-labelledby={id}
      className="tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-10"
    >
      <div
        className={`tw-grid tw-min-w-0 tw-gap-x-12 tw-gap-y-8 lg:tw-grid-cols-[minmax(0,48rem)_11rem] ${
          paired ? "xl:tw-grid-cols-[minmax(0,48rem)_22rem]" : ""
        }`}
      >
        <div className="tw-min-w-0 lg:tw-col-start-1">
          <h2 id={id} className={HEADING}>
            {heading}
          </h2>
          <div className={PROSE}>{children}</div>
        </div>
        {figures.length === 0 ? null : (
          <MuseumLabel
            as="ul"
            labelKey="museum.squiggle.lore.figures"
            className={`tw-m-0 tw-grid tw-max-w-md tw-list-none tw-grid-cols-2 tw-gap-4 tw-p-0 lg:tw-col-start-2 lg:tw-row-span-2 lg:tw-row-start-1 lg:tw-max-w-none lg:tw-grid-cols-1 lg:tw-content-start ${
              paired ? "xl:tw-grid-cols-2" : ""
            }`}
          >
            {figures}
          </MuseumLabel>
        )}
        <SourceList sources={sources} />
      </div>
    </section>
  );
}
