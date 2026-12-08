import {
  dayZeroSquiggles,
  timelineSquiggles,
} from "@/app/museum/network/series/_squiggle/day0/dayZeroModel";
import { KEPT_PAGE } from "@/app/museum/network/series/_squiggle/kept/record";
import {
  HOLDINGS,
  loreChain,
  type HoldingMuseum,
} from "@/app/museum/network/series/_squiggle/lore/loreModel";
import { squiggleNumbers } from "@/app/museum/network/series/_squiggle/numbers/numbersModel";
import { snowfroChain } from "@/app/museum/network/series/_squiggle/snowfro/snowfroModel";
import {
  firstTokens,
  nameGroups,
  spectrumIs,
  typeIs,
} from "@/app/museum/network/series/_squiggle/types/typesModel";
import type { MessageKey } from "@/i18n/messages";
import { SQUIGGLE_ROOMS, type SquiggleRoom } from "./exhibition";
import type { SquiggleFacts } from "./facts";
import { SQUIGGLE_TYPES } from "./script";
import { MUSEUM_TOKEN, type SquiggleTokenSet } from "./tokenSet";
import { SQUIGGLE_SPECTRUMS } from "./traits";

/*
 * What a token's page says about the token's place outside the explorer: the
 * museums whose records list it, from the Lore room's holdings, and the rooms
 * of the exhibition that name or show it, from each room's own model where
 * the model holds the tokens. Where only a room's text names a token, the
 * token is listed here, with the room.
 */

/** One museum accession that includes the token. */
export interface TokenHolding {
  readonly museum: HoldingMuseum;
  /** Null when the museum's record gives only the year of accession. */
  readonly accession: string | null;
  readonly year: number;
  readonly credit: MessageKey;
  readonly href: string;
}

/** The museum accessions, in the Lore room's table, that list `id`. */
export function tokenHoldings(id: number): TokenHolding[] {
  return HOLDINGS.flatMap((holding) =>
    holding.rows
      .filter((row) => row.tokens.includes(id))
      .map((row) => ({
        museum: holding.museum,
        accession: row.accession,
        year: row.year,
        credit: row.credit,
        href: row.href,
      }))
  );
}

/** Why a room names a token, where the page says more than the room's name. */
export type MentionNote = "dayZeroFirst" | "dayZeroLast";

export interface TokenMention {
  readonly room: SquiggleRoom;
  readonly note: MentionNote | null;
}

/** How many of the day's Squiggles the Day 0 room draws (its `SHOWN`). */
const DAY_ZERO_SHOWN = 60;

const tokenIds = (facts: readonly SquiggleFacts[]) =>
  facts.map((fact) => fact.token.tokenId);

interface RoomTokens {
  readonly room: SquiggleRoom;
  readonly tokens: readonly number[];
  readonly note?: MentionNote;
}

/** Every token a room names or shows, room by room. */
function roomTokens(
  set: SquiggleTokenSet,
  facts: readonly SquiggleFacts[]
): RoomTokens[] {
  const day = dayZeroSquiggles(set);
  const lore = loreChain(set, facts);
  const typeExamples = SQUIGGLE_TYPES.flatMap((type) =>
    tokenIds(firstTokens(facts, typeIs(type)))
  );
  const spectrumExamples = SQUIGGLE_SPECTRUMS.filter(
    (spectrum) => spectrum !== "Normal"
  ).flatMap((spectrum) => tokenIds(firstTokens(facts, spectrumIs(spectrum))));
  const firstOfEachName = nameGroups(facts).flatMap(({ rows }) =>
    rows.flatMap((row) => (row.first === null ? [] : [row.first]))
  );
  const entries: RoomTokens[] = [
    {
      room: "types",
      tokens: [
        ...typeExamples,
        ...spectrumExamples,
        ...firstOfEachName,
        // The room's text works #6529 through the spectrum count
        // (museum.squiggle.types.spectrumsLabels).
        MUSEUM_TOKEN,
      ],
    },
    // The script room draws #6529 unless the address asks for another.
    { room: "script", tokens: [MUSEUM_TOKEN] },
    {
      room: "day-0",
      tokens: [
        ...(set.launch === null ? [] : timelineSquiggles(set.launch)),
        ...day.slice(0, DAY_ZERO_SHOWN).map((token) => token.tokenId),
      ],
    },
    {
      room: "snowfro",
      tokens: Object.keys(snowfroChain(set, facts).tokens).map(Number),
    },
    {
      room: "lore",
      tokens: [
        lore.dao.id,
        ...lore.hyperPipes.map((token) => token.id),
        ...HOLDINGS.flatMap((holding) =>
          holding.rows.flatMap((row) => row.tokens)
        ),
        // The museums table's own row: the 6529 Network Museum's #6529.
        MUSEUM_TOKEN,
      ],
    },
    {
      room: "numbers",
      tokens: squiggleNumbers(set, facts).types.flatMap((type) =>
        type.example === null ? [] : [type.example.tokenId]
      ),
    },
    { room: "kept", tokens: [KEPT_PAGE.tokenId] },
    // The room tells how #6529 came to the Museum.
    { room: "acquisition", tokens: [MUSEUM_TOKEN] },
  ];
  // The room's text names the day's first and last Squiggle.
  const first = day[0];
  const last = day.length > 1 ? day.at(-1) : undefined;
  if (first !== undefined) {
    entries.push({
      room: "day-0",
      tokens: [first.tokenId],
      note: "dayZeroFirst",
    });
  }
  if (last !== undefined) {
    entries.push({
      room: "day-0",
      tokens: [last.tokenId],
      note: "dayZeroLast",
    });
  }
  return entries;
}

const cache = new WeakMap<
  SquiggleTokenSet,
  ReadonlyMap<number, readonly TokenMention[]>
>();

function mentionsBySet(
  set: SquiggleTokenSet,
  facts: readonly SquiggleFacts[]
): ReadonlyMap<number, readonly TokenMention[]> {
  const notes = new Map<number, Map<SquiggleRoom, MentionNote | null>>();
  for (const { room, tokens, note } of roomTokens(set, facts)) {
    for (const id of tokens) {
      const rooms =
        notes.get(id) ?? new Map<SquiggleRoom, MentionNote | null>();
      rooms.set(room, note ?? rooms.get(room) ?? null);
      notes.set(id, rooms);
    }
  }
  const mentions = new Map<number, readonly TokenMention[]>();
  for (const [id, rooms] of notes) {
    mentions.set(
      id,
      SQUIGGLE_ROOMS.filter((room) => rooms.has(room)).map((room) => ({
        room,
        note: rooms.get(room) ?? null,
      }))
    );
  }
  return mentions;
}

/**
 * The rooms that name or show token `id`, in walking order. Worked out once
 * per token set.
 */
export function tokenMentions(
  set: SquiggleTokenSet,
  facts: readonly SquiggleFacts[],
  id: number
): readonly TokenMention[] {
  let mentions = cache.get(set);
  if (mentions === undefined) {
    mentions = mentionsBySet(set, facts);
    cache.set(set, mentions);
  }
  return mentions.get(id) ?? [];
}
