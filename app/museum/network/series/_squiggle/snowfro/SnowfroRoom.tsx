import {
  museumUnixDay,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import Link from "next/link";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { DAY_ZERO_START } from "@/lib/museum/squiggle/facts";
import { SquiggleTime } from "../SquiggleValues";
import { MUSEUM_WORK_ID } from "../lore/loreModel";
import {
  CollectionLink,
  CrossLink,
  Kind,
  mintSource,
  pauseSource,
  Quote,
  rich,
  Story,
  textSource,
  tokenLink,
  TokenFigure,
} from "../lore/storyParts";
import {
  SNOWFRO_ARTIST_SLUG,
  SNOWFRO_SOURCES,
  type SnowfroChain,
} from "./snowfroModel";

type Cited = keyof typeof SNOWFRO_SOURCES;

const CITE_KEYS: Partial<Record<Cited, MessageKey>> = {
  link: "museum.squiggle.snowfro.cite.link",
  nftEvening: "museum.squiggle.snowfro.cite.nftEvening",
  threeYear: "museum.squiggle.snowfro.cite.threeYear",
  lacmaUnframed: "museum.squiggle.snowfro.cite.lacmaUnframed",
  podcast: "museum.squiggle.snowfro.cite.podcast",
  coindesk: "museum.squiggle.snowfro.cite.coindesk",
  brightMoments: "museum.squiggle.snowfro.cite.brightMoments",
};

/** A quote from the room's strings, cited to the page it was copied from. */
function Said({ quote, from }: Readonly<{ quote: MessageKey; from: Cited }>) {
  const cite = CITE_KEYS[from];
  return (
    <Quote
      text={t(DEFAULT_LOCALE, quote)}
      cite={cite === undefined ? "" : museumText(cite)}
      href={SNOWFRO_SOURCES[from].href}
    />
  );
}

/**
 * The Snowfro room: Erick Calderon on the Squiggle and Art Blocks in his
 * own published words, each quote exact and cited, with the Squiggles he
 * names drawn beside the story. Without the token set the stories keep
 * their words and drop what the chain gives.
 */
export function SnowfroRoom({
  chain,
}: Readonly<{ chain: SnowfroChain | null }>) {
  const tokens = chain?.tokens;
  const pause = chain?.pause;

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-14">
      <div className="tw-max-w-3xl">
        <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-200 sm:tw-text-lg sm:tw-leading-8">
          {rich("museum.squiggle.snowfro.intro", {
            artist: (
              <Link
                href={museumRoutes.artist(SNOWFRO_ARTIST_SLUG)}
                className={TEXT_LINK}
              >
                {museumText("museum.squiggle.snowfro.artistName")}
              </Link>
            ),
          })}
        </p>
        <p className="tw-m-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-400">
          <Kind kind="museum" />
          {textSource(SNOWFRO_SOURCES.lacmaRecord).line}
        </p>
      </div>

      <Story
        id="snowfro-origin"
        heading={museumText("museum.squiggle.snowfro.origin.heading")}
        sources={[
          textSource(SNOWFRO_SOURCES.link),
          textSource(SNOWFRO_SOURCES.lacmaUnframed),
          textSource(SNOWFRO_SOURCES.nftEvening),
          ...(tokens === undefined ? [] : [mintSource(tokens[0])]),
        ]}
        {...(tokens === undefined
          ? {}
          : { figures: [<TokenFigure key={0} token={tokens[0]} />] })}
      >
        <p>{museumText("museum.squiggle.snowfro.origin.p1")}</p>
        <Said quote="museum.squiggle.snowfro.origin.q1" from="link" />
        <p>{museumText("museum.squiggle.snowfro.origin.p2")}</p>
        <Said quote="museum.squiggle.snowfro.origin.q2" from="nftEvening" />
        {tokens === undefined ? null : (
          <p>
            {rich("museum.squiggle.snowfro.origin.chain", {
              token: tokenLink(0),
              date: museumUnixDay(tokens[0].mintUnix),
              time: <SquiggleTime unix={tokens[0].mintUnix} />,
            })}
          </p>
        )}
      </Story>

      <Story
        id="snowfro-art-blocks"
        heading={museumText("museum.squiggle.snowfro.artBlocks.heading")}
        sources={[
          textSource(SNOWFRO_SOURCES.link),
          textSource(SNOWFRO_SOURCES.threeYear),
        ]}
      >
        <p>{museumText("museum.squiggle.snowfro.artBlocks.p1")}</p>
        <Said quote="museum.squiggle.snowfro.artBlocks.q1" from="link" />
        <p>{museumText("museum.squiggle.snowfro.artBlocks.p2")}</p>
        <Said quote="museum.squiggle.snowfro.artBlocks.q2" from="threeYear" />
        <p>
          {rich("museum.squiggle.snowfro.artBlocks.p3", {
            launch: museumUnixDay(DAY_ZERO_START),
            projects: (
              <Link href={squiggleRoutes.room("day-0")} className={TEXT_LINK}>
                {museumText("museum.squiggle.snowfro.artBlocks.projects")}
              </Link>
            ),
          })}
        </p>
      </Story>

      <Story
        id="snowfro-click"
        heading={museumText("museum.squiggle.snowfro.click.heading")}
        sources={[
          textSource(SNOWFRO_SOURCES.lacmaUnframed),
          textSource(SNOWFRO_SOURCES.podcast),
        ]}
      >
        <p>{museumText("museum.squiggle.snowfro.click.p1")}</p>
        <Said quote="museum.squiggle.snowfro.click.q1" from="lacmaUnframed" />
        <p>{museumText("museum.squiggle.snowfro.click.p2")}</p>
        <Said quote="museum.squiggle.snowfro.click.q2" from="podcast" />
        <p>{museumText("museum.squiggle.snowfro.click.p3")}</p>
      </Story>

      <Story
        id="snowfro-pause"
        heading={museumText("museum.squiggle.snowfro.pause.heading")}
        sources={[
          ...(pause === undefined ? [] : [pauseSource(pause)]),
          textSource(SNOWFRO_SOURCES.podcast),
          textSource(SNOWFRO_SOURCES.coindesk),
        ]}
      >
        {pause === undefined ? null : (
          <p>
            {museumText("museum.squiggle.snowfro.pause.chain", {
              date: museumUnixDay(pause.unix),
              minted: museumInteger(pause.publicCount),
              total: museumInteger(pause.total),
            })}
          </p>
        )}
        <p>{museumText("museum.squiggle.snowfro.pause.p1")}</p>
        <p>{museumText("museum.squiggle.snowfro.pause.p2")}</p>
        <Said quote="museum.squiggle.snowfro.pause.q1" from="coindesk" />
        <CrossLink href={`${squiggleRoutes.room("lore")}#lore-pause`}>
          {museumText("museum.squiggle.snowfro.pause.loreLink")}
        </CrossLink>
      </Story>

      <Story
        id="snowfro-gifts"
        heading={museumText("museum.squiggle.snowfro.gifts.heading")}
        sources={[
          textSource(SNOWFRO_SOURCES.coindesk),
          textSource(SNOWFRO_SOURCES.metaversalist),
          textSource(SNOWFRO_SOURCES.brightMoments),
          ...(tokens === undefined ? [] : [mintSource(tokens[9998])]),
        ]}
        {...(tokens === undefined
          ? {}
          : { figures: [<TokenFigure key={9998} token={tokens[9998]} />] })}
      >
        <p>{museumText("museum.squiggle.snowfro.gifts.p1")}</p>
        <Said quote="museum.squiggle.snowfro.gifts.q1" from="coindesk" />
        <p>
          {rich("museum.squiggle.snowfro.gifts.p2", {
            t9998: tokenLink(9998),
            t9999: tokenLink(9999),
          })}
        </p>
        <p>{museumText("museum.squiggle.snowfro.gifts.p3")}</p>
        <Said quote="museum.squiggle.snowfro.gifts.q2" from="brightMoments" />
      </Story>

      <Story
        id="snowfro-museums"
        heading={museumText("museum.squiggle.snowfro.museums.heading")}
        sources={[
          textSource(SNOWFRO_SOURCES.lacmaRecord),
          textSource(SNOWFRO_SOURCES.lacmaUnframed),
          ...(tokens === undefined ? [] : [mintSource(tokens[9999])]),
          textSource(SNOWFRO_SOURCES.momaRecord),
        ]}
        {...(tokens === undefined
          ? {}
          : {
              figures: [
                <TokenFigure key={9999} token={tokens[9999]} />,
                <TokenFigure key={8107} token={tokens[8107]} />,
              ],
            })}
      >
        {tokens === undefined ? null : (
          <p>
            {rich("museum.squiggle.snowfro.museums.p1", {
              t9999: tokenLink(9999),
              date: museumUnixDay(tokens[9999].mintUnix),
              time: <SquiggleTime unix={tokens[9999].mintUnix} />,
            })}
          </p>
        )}
        <Said quote="museum.squiggle.snowfro.museums.q1" from="lacmaUnframed" />
        <p>
          {rich("museum.squiggle.snowfro.museums.p2", {
            t8107: tokenLink(8107),
          })}
        </p>
        <CrossLink href={`${squiggleRoutes.room("lore")}#lore-museums`}>
          {museumText("museum.squiggle.snowfro.museums.loreLink")}
        </CrossLink>
      </Story>

      <Story
        id="snowfro-ribbed"
        heading={museumText("museum.squiggle.snowfro.ribbed.heading")}
        sources={[textSource(SNOWFRO_SOURCES.podcast)]}
        {...(tokens === undefined
          ? {}
          : {
              figures: [
                <TokenFigure
                  key={6529}
                  token={tokens[6529]}
                  extra={
                    <CollectionLink href={museumRoutes.work(MUSEUM_WORK_ID)} />
                  }
                />,
              ],
            })}
      >
        <p>{museumText("museum.squiggle.snowfro.ribbed.p1")}</p>
        <Said quote="museum.squiggle.snowfro.ribbed.q1" from="podcast" />
        <p>{museumText("museum.squiggle.snowfro.ribbed.p2")}</p>
        <Said quote="museum.squiggle.snowfro.ribbed.q2" from="podcast" />
        {chain === null ? null : (
          <p>
            {rich("museum.squiggle.snowfro.ribbed.chain", {
              count: museumInteger(chain.ribbedCount),
              total: museumInteger(chain.pause.total),
              token: tokenLink(6529),
            })}
          </p>
        )}
      </Story>

      <Story
        id="snowfro-favourites"
        heading={museumText("museum.squiggle.snowfro.favourites.heading")}
        sources={[textSource(SNOWFRO_SOURCES.podcast)]}
        {...(tokens === undefined
          ? {}
          : { figures: [<TokenFigure key={1981} token={tokens[1981]} />] })}
      >
        <p>{museumText("museum.squiggle.snowfro.favourites.p1")}</p>
        <Said quote="museum.squiggle.snowfro.favourites.q1" from="podcast" />
        <p>
          {rich("museum.squiggle.snowfro.favourites.p2", {
            t1981: tokenLink(1981),
          })}
        </p>
        <Said quote="museum.squiggle.snowfro.favourites.q2" from="podcast" />
      </Story>
    </div>
  );
}
