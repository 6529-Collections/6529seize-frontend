import {
  museumUnixDay,
  museumLabel,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import {
  MuseumLabel,
  MuseumLabelLink,
} from "@/components/museum/catalogue/MuseumLanguage";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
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
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { ipfsGatewayHref } from "@/lib/museum/catalogue/sourceFiles";
import {
  squiggleRoutes,
  tokenFromSegment,
} from "@/lib/museum/squiggle/exhibition";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import { etherFromWei, shortHex, unixDay } from "@/lib/museum/squiggle/format";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import {
  tokenHoldings,
  tokenMentions,
  type TokenHolding,
  type TokenMention,
} from "@/lib/museum/squiggle/tokenMentions";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { officialTraitRows } from "@/lib/museum/squiggle/traits";
import { squiggleViewerUrl } from "@/lib/museum/squiggle/viewer";
import { explorerHref } from "../../../_squiggle/explorerModel";
import { SquiggleEther, SquiggleTime } from "../../../_squiggle/SquiggleValues";
import { LiveSquiggle } from "../../../_squiggle/LiveSquiggle";
import { roomName, RoomShell } from "../../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  TokenSetUnavailable,
} from "../../../_squiggle/roomPage";

const locale = DEFAULT_LOCALE;

/** The Museum's work page for #6529, its token in the Collection. */
const MUSEUM_WORK_ID = "6529NM-W-0060";

interface TokenRouteProps {
  readonly params: Promise<{ slug: string; token: string }>;
}

async function tokenOf(params: TokenRouteProps["params"]): Promise<number> {
  const { slug, token } = await params;
  await requireSquiggleSeries(Promise.resolve({ slug }));
  const id = tokenFromSegment(token);
  if (id === null) notFound();
  return id;
}

export async function generateMetadata({
  params,
}: TokenRouteProps): Promise<Metadata> {
  await connection();
  const id = await tokenOf(params);
  const state = await getSquiggleTokenSet();
  const title = t(locale, "museum.squiggle.token.title", { number: id });
  if (state.status !== "ready") {
    return museumMetadata({
      title,
      description: t(locale, "museum.squiggle.meta.squiggles"),
      path: squiggleRoutes.token(id),
    });
  }
  const facts = squiggleFacts(state.set)[id]!;
  return museumMetadata({
    title,
    description: t(locale, "museum.squiggle.token.description", {
      number: id,
      type: facts.traits.type,
      date: unixDay(facts.token.mint.unix),
    }),
    path: squiggleRoutes.token(id),
  });
}

function Row({
  label,
  children,
}: Readonly<{ label: React.ReactNode; children: React.ReactNode }>) {
  return (
    <div className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-x-5 @[20rem]/facts:tw-grid-cols-[minmax(6.5rem,8rem)_minmax(0,1fr)]">
      <dt className="tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-iron-100 [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

const FACT_GRID =
  "tw-m-0 tw-grid tw-grid-cols-1 tw-gap-y-2.5 tw-text-sm tw-leading-6 tw-@container/facts";

const TALL_LINK = `${LIST_LINK} tw-inline-flex tw-min-h-11 tw-max-w-full tw-items-center @[20rem]/facts:-tw-my-2.5`;

const EYEBROW =
  "tw-m-0 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500";

/** A message with React parts in its placeholders. */
function Rich({
  messageKey,
  params,
}: Readonly<{
  messageKey: MessageKey;
  params: Readonly<Record<string, ReactNode>>;
}>) {
  return museumText(messageKey, params);
}

/** One accession: the museum, its number (or year) and its credit line. */
function holdingText(holding: TokenHolding) {
  const museum = museumText(
    `museum.squiggle.lore.museums.${holding.museum}.name`
  );
  const credit = museumText(holding.credit);
  return holding.accession === null
    ? museumText("museum.squiggle.token.holdingYear", {
        museum,
        year: holding.year,
        credit,
      })
    : museumText("museum.squiggle.token.holding", {
        museum,
        accession: holding.accession,
        credit,
      });
}

/**
 * After the work and its facts: the museums whose records list the token,
 * from the Lore room's table, and the rooms of the exhibition that name or
 * show it. They follow the work so that on a phone the live Squiggle stays
 * on the first screen under the title.
 */
function TokenPlaces({
  holdings,
  mentions,
}: Readonly<{
  holdings: readonly TokenHolding[];
  mentions: readonly TokenMention[];
}>) {
  if (holdings.length === 0 && mentions.length === 0) return null;
  return (
    <div className="tw-mt-12 tw-flex tw-max-w-3xl tw-flex-col tw-gap-5 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8">
      {holdings.length === 0 ? null : (
        <section aria-labelledby="squiggle-holdings">
          <h2 id="squiggle-holdings" className={EYEBROW}>
            {museumText("museum.squiggle.token.holdingsHeading")}
          </h2>
          <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0 tw-text-base tw-leading-7 tw-text-iron-100">
            {holdings.map((holding) => (
              <li
                key={`${holding.museum}-${holding.accession ?? holding.year}`}
              >
                {holdingText(holding)}{" "}
                <a
                  href={holding.href}
                  className={TEXT_LINK}
                  rel="noopener noreferrer"
                >
                  {museumText(
                    `museum.squiggle.lore.museums.${holding.museum}.record`
                  )}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {mentions.length === 0 ? null : (
        <section aria-labelledby="squiggle-mentions">
          <h2 id="squiggle-mentions" className={EYEBROW}>
            {museumText("museum.squiggle.token.mentionsHeading")}
          </h2>
          <ul className="tw-m-0 tw-mt-1 tw-flex tw-list-none tw-flex-wrap tw-gap-x-6 tw-p-0 tw-text-base tw-text-iron-300">
            {mentions.map(({ room, note }) => {
              const link = (
                <Link
                  href={squiggleRoutes.room(room)}
                  className={`${LIST_LINK} tw-inline-flex tw-min-h-11 tw-items-center`}
                >
                  {roomName(room)}
                </Link>
              );
              return (
                <li key={room}>
                  {note === null ? (
                    link
                  ) : (
                    <Rich
                      messageKey="museum.squiggle.token.mentionNote"
                      params={{
                        room: link,
                        note: museumText(
                          `museum.squiggle.token.mention.${note}`
                        ),
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function SubHeading({
  id,
  children,
}: Readonly<{ id: string; children: React.ReactNode }>) {
  return (
    <h2
      id={id}
      className="tw-m-0 tw-mb-4 tw-text-lg tw-font-semibold tw-tracking-tight tw-text-iron-50"
    >
      {children}
    </h2>
  );
}

export default async function SquiggleTokenPage({ params }: TokenRouteProps) {
  await connection();
  const id = await tokenOf(params);
  const state = await getSquiggleTokenSet();
  const trailEnd = { label: `#${id}`, href: squiggleRoutes.token(id) };
  if (state.status !== "ready") {
    return (
      <RoomShell room="squiggles" trailEnd={trailEnd}>
        <TokenSetUnavailable retryHref={squiggleRoutes.token(id)} />
      </RoomShell>
    );
  }
  const allFacts = squiggleFacts(state.set);
  const facts = allFacts[id]!;
  const { token, traits, community, sameTraits } = facts;
  const { mint } = token;
  const held = id === MUSEUM_TOKEN;
  const previous = id > 0 ? id - 1 : null;
  const next = id < state.set.tokens.length - 1 ? id + 1 : null;
  /** The explorer filtered to this token's value, for Type and Spectrum. */
  const traitHrefs: Readonly<Record<string, string>> = {
    Type: explorerHref({ types: new Set([traits.type]) }),
    Spectrum: explorerHref({ spectrums: new Set([traits.spectrum]) }),
  };

  return (
    <RoomShell room="squiggles" trailEnd={trailEnd}>
      <header className="tw-mb-8 tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-4">
        <div className="tw-min-w-0">
          <h1 className="tw-m-0 tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-4xl">
            {museumText("museum.squiggle.token.title", { number: id })}
          </h1>
          <p className="tw-m-0 tw-mt-2 tw-text-base tw-text-iron-300">
            {museumText("museum.squiggle.token.byline", {
              type: traits.type,
              date: museumUnixDay(mint.unix),
            })}
          </p>
        </div>
        <MuseumLabel
          as="nav"
          labelName="neighbours"
          className="tw-flex tw-flex-wrap tw-gap-2"
        >
          {previous === null ? null : (
            <Link
              href={squiggleRoutes.token(previous)}
              rel="prev"
              className={`tw-inline-flex tw-min-h-11 tw-shrink-0 tw-items-center tw-whitespace-nowrap tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-px-3 tw-text-sm tw-text-iron-100 tw-no-underline hover:tw-border-iron-400 ${FOCUS_RING}`}
            >
              <span aria-hidden="true">←&nbsp;</span>
              {`#${previous}`}
            </Link>
          )}
          {next === null ? null : (
            <Link
              href={squiggleRoutes.token(next)}
              rel="next"
              className={`tw-inline-flex tw-min-h-11 tw-shrink-0 tw-items-center tw-whitespace-nowrap tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-px-3 tw-text-sm tw-text-iron-100 tw-no-underline hover:tw-border-iron-400 ${FOCUS_RING}`}
            >
              {`#${next}`}
              <span aria-hidden="true">&nbsp;→</span>
            </Link>
          )}
        </MuseumLabel>
      </header>

      {held ? (
        <p className="tw-m-0 tw-mb-6 tw-inline-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1 tw-rounded-full tw-border tw-border-solid tw-border-primary-400/60 tw-px-4 tw-py-2 tw-text-sm tw-text-iron-100">
          <span className="tw-font-semibold">
            {museumText("museum.squiggle.explorer.inCollection")}
          </span>
          <Link href={museumRoutes.work(MUSEUM_WORK_ID)} className={TEXT_LINK}>
            {museumText("museum.squiggle.token.workPage")}
          </Link>
        </p>
      ) : null}

      <div className="tw-grid tw-min-w-0 tw-gap-10 lg:tw-grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]">
        <LiveSquiggle
          src={squiggleViewerUrl(id, token.hash)}
          title={museumLabel("museum.squiggle.live.frameTitle", { number: id })}
        />
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-10">
          <section aria-labelledby="squiggle-mint">
            <SubHeading id="squiggle-mint">
              {museumText("museum.squiggle.token.mint")}
            </SubHeading>
            <dl className={FACT_GRID}>
              <Row label={museumText("museum.squiggle.token.minted")}>
                {museumUnixDay(mint.unix)}, <SquiggleTime unix={mint.unix} />
              </Row>
              <Row label={museumText("museum.squiggle.token.transaction")}>
                <a
                  href={ethereumTransactionUrl(mint.transaction)}
                  className={`${TEXT_LINK} tw-font-mono tw-text-xs`}
                  rel="noopener noreferrer"
                >
                  {shortHex(mint.transaction, 10, 8)}
                </a>
                <span className="tw-text-iron-500">
                  {" "}
                  {museumText("museum.squiggle.token.block", {
                    block: museumInteger(mint.block),
                  })}
                </span>
              </Row>
              <Row label={museumText("museum.squiggle.token.sender")}>
                <a
                  href={ethereumAddressUrl(mint.sender)}
                  className={`${TEXT_LINK} tw-font-mono tw-text-xs`}
                  rel="noopener noreferrer"
                >
                  {shortHex(mint.sender, 8, 6)}
                </a>
              </Row>
              {mint.recipient === mint.sender ? null : (
                <Row label={museumText("museum.squiggle.token.recipient")}>
                  <a
                    href={ethereumAddressUrl(mint.recipient)}
                    className={`${TEXT_LINK} tw-font-mono tw-text-xs`}
                    rel="noopener noreferrer"
                  >
                    {shortHex(mint.recipient, 8, 6)}
                  </a>
                </Row>
              )}
              <Row label={museumText("museum.squiggle.token.paid")}>
                {museumText("museum.squiggle.token.ether", {
                  amount: (
                    <SquiggleEther amount={etherFromWei(mint.valueWei)} />
                  ),
                })}
              </Row>
              <Row label={museumText("museum.squiggle.explorer.phase")}>
                {museumText(`museum.squiggle.phase.${token.phase}`)}
              </Row>
              <Row label={museumText("museum.squiggle.token.hash")}>
                <span className="tw-break-all tw-font-mono tw-text-xs tw-leading-5 tw-text-iron-200">
                  {token.hash}
                </span>
              </Row>
            </dl>
            <p className="tw-m-0 tw-mt-3 tw-text-xs tw-leading-5 tw-text-iron-500">
              <Rich
                messageKey="museum.squiggle.token.mintSource"
                params={{
                  cid: (
                    <a
                      href={ipfsGatewayHref(state.cid)}
                      className={`${TEXT_LINK} tw-break-all tw-font-mono`}
                      rel="noopener noreferrer"
                    >
                      {state.cid}
                    </a>
                  ),
                }}
              />
            </p>
          </section>

          <section aria-labelledby="squiggle-official">
            <SubHeading id="squiggle-official">
              {museumText("museum.squiggle.token.official")}
            </SubHeading>
            <dl className={FACT_GRID}>
              {officialTraitRows(traits).map(([name, value]) => {
                const href = traitHrefs[name];
                return (
                  <Row key={name} label={name}>
                    {href === undefined ? (
                      value
                    ) : (
                      <MuseumLabelLink
                        href={href}
                        className={TALL_LINK}
                        labelName="traitLink"
                        labelValues={{ value, trait: name }}
                      >
                        <span className="tw-min-w-0">{value}</span>
                      </MuseumLabelLink>
                    )}
                  </Row>
                );
              })}
            </dl>
          </section>

          <section aria-labelledby="squiggle-community">
            <SubHeading id="squiggle-community">
              {museumText("museum.squiggle.token.community")}
            </SubHeading>
            {community.length === 0 ? (
              <p className="tw-m-0 tw-text-sm tw-text-iron-400">
                {museumText("museum.squiggle.token.communityNone", {
                  number: id,
                })}
              </p>
            ) : (
              <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-x-5 tw-p-0 tw-text-sm">
                {community.map((name) => (
                  <li key={name}>
                    <MuseumLabelLink
                      href={explorerHref({ names: new Set([name]) })}
                      className={`${LIST_LINK} tw-inline-flex tw-min-h-11 tw-items-center`}
                      labelName="nameLink"
                      labelValues={{
                        name,
                      }}
                    >
                      {name}
                    </MuseumLabelLink>
                  </li>
                ))}
              </ul>
            )}
            <p className="tw-m-0 tw-mt-3 tw-text-xs tw-leading-5 tw-text-iron-500">
              {museumText("museum.squiggle.token.communitySource")}
            </p>
            {sameTraits.length === 0 ? null : (
              <p className="tw-m-0 tw-mt-4 tw-text-sm tw-text-iron-200">
                {museumText("museum.squiggle.token.sameTraits")}{" "}
                {sameTraits.map((other, index) => (
                  <span key={other}>
                    {index === 0 ? "" : ", "}
                    <Link
                      href={squiggleRoutes.token(other)}
                      className={LIST_LINK}
                    >
                      {`#${other}`}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </section>
        </div>
      </div>

      <TokenPlaces
        holdings={tokenHoldings(id)}
        mentions={tokenMentions(state.set, allFacts, id)}
      />
    </RoomShell>
  );
}
