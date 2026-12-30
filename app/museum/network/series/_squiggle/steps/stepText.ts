import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";

import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import {
  BACKGROUND_GREYS,
  discCount,
  type SquiggleParams,
} from "@/lib/museum/squiggle/script";
import {
  byteRole,
  decimal,
  discKind,
  editedBytes,
  hueRun,
  LAYER_IDS,
  lastHeightByte,
  ribCount,
  whole,
  type Edits,
  type Layers,
  type LineRange,
  type StepId,
} from "./stepModel";

/*
 * The words of the explorer for one hash, with its numbers filled in.
 */

export function stepName(
  step: StepId,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, `museum.squiggle.steps.name.${step}`);
}

/** "a, b and c", as the Museum writes a list. */
function andList(
  parts: readonly string[],
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (parts.length < 2) return parts[0] ?? "";
  return t(locale, "museum.squiggle.steps.and", {
    first: parts.slice(0, -1).join(", "),
    last: parts[parts.length - 1]!,
  });
}

/** "39–40 and 50–51". */
export function linesList(
  ranges: readonly LineRange[],
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return andList(
    ranges.map(([from, to]) =>
      from === to
        ? String(from)
        : t(locale, "museum.squiggle.steps.range", { from, to })
    ),
    locale
  );
}

/** Hue as the room writes it: one decimal at most. */
function hue(value: number, locale: MessageLocale = DEFAULT_LOCALE): string {
  return decimal(value, 1, locale);
}

function byteValues(params: SquiggleParams): Record<string, number> {
  const values: Record<string, number> = {};
  for (const index of [22, 23, 24, 25, 26, 27, 28, 29, 30, 31]) {
    values[`b${index}`] = params.bytes[index]!;
  }
  return values;
}

function typeParagraphs(
  params: SquiggleParams,
  locale: MessageLocale = DEFAULT_LOCALE
): string[] {
  const values = byteValues(params);
  switch (params.type) {
    case "Ribbed":
      return [
        t(locale, "museum.squiggle.steps.type.ribbed", values),
        t(locale, "museum.squiggle.steps.type.ribs", {
          div: params.div,
          r0: 0,
          r1: params.div,
          r2: params.div * 2,
          grey: params.ribGrey,
          ribs: whole(ribCount(params), locale),
        }),
      ];
    case "Bold": {
      const lines = [t(locale, "museum.squiggle.steps.type.bold", values)];
      if (params.segmented) {
        lines.push(t(locale, "museum.squiggle.steps.type.boldRibs", values));
      }
      return lines;
    }
    case "Slinky":
      return [t(locale, "museum.squiggle.steps.type.slinky", values)];
    case "Pipe":
      return [t(locale, "museum.squiggle.steps.type.pipe", values)];
    case "Fuzzy":
      return [t(locale, "museum.squiggle.steps.type.fuzzy", values)];
    case "Normal":
      return [t(locale, "museum.squiggle.steps.type.normal", values)];
  }
}

function discParagraph(
  params: SquiggleParams,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const values = {
    spans: params.spans,
    steps: whole(params.steps, locale),
    positions: whole(params.steps + 1, locale),
    count: whole(discCount(params), locale),
  };
  const kind = discKind(params);
  switch (kind) {
    case "disc":
    case "bold":
      return t(locale, "museum.squiggle.steps.discs.disc", {
        ...values,
        size: t(
          locale,
          kind === "bold"
            ? "museum.squiggle.steps.discs.size.fifth"
            : "museum.squiggle.steps.discs.size.thirteenth"
        ),
      });
    case "ring":
      return t(locale, "museum.squiggle.steps.discs.ring", values);
    case "pipe":
      return t(locale, "museum.squiggle.steps.discs.pipe", values);
    case "fuzzy":
      return t(locale, "museum.squiggle.steps.discs.fuzzy", values);
  }
}

/** Which way the colour runs, and whether byte 29 at 255 wraps it. */
function colourDirectionKey(params: SquiggleParams): MessageKey {
  if (params.reverse) return "museum.squiggle.steps.colour.reverse";
  if (params.bytes[29] === 255) {
    return "museum.squiggle.steps.colour.forwardWrap";
  }
  return "museum.squiggle.steps.colour.forward";
}

function colourParagraphs(
  params: SquiggleParams,
  locale: MessageLocale = DEFAULT_LOCALE
): string[] {
  const { first, last } = hueRun(params);
  const values = {
    ...byteValues(params),
    first: hue(first, locale),
    last: hue(last, locale),
    spread: decimal(params.spread, 2, locale),
  };
  return [
    t(locale, colourDirectionKey(params), values),
    t(
      locale,
      params.spread === 0.5
        ? "museum.squiggle.steps.colour.hyper"
        : "museum.squiggle.steps.colour.spread",
      values
    ),
  ];
}

/** Which bytes set heights, and which a longer line would read. */
function heightUse(
  last: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (last === 20) return t(locale, "museum.squiggle.steps.hash.use");
  if (last === 19) return t(locale, "museum.squiggle.steps.hash.useOne");
  return t(locale, "museum.squiggle.steps.hash.useShort", {
    last,
    from: last + 1,
  });
}

/** The sentences of a step for one hash. */
export function stepParagraphs(
  step: StepId,
  params: SquiggleParams,
  locale: MessageLocale = DEFAULT_LOCALE
): string[] {
  const last = lastHeightByte(params);
  switch (step) {
    case "hash":
      return [
        t(locale, "museum.squiggle.steps.hash.text"),
        heightUse(last, locale),
      ];
    case "parameters":
      return [t(locale, "museum.squiggle.steps.parameters.text")];
    case "points":
      return [
        t(locale, "museum.squiggle.steps.points.text", {
          b26: params.bytes[26]!,
          segments: decimal(params.segments, 2, locale),
          spans: params.spans,
          joined: params.spans + 1,
          points: params.spans + 3,
          last,
        }),
        t(locale, "museum.squiggle.steps.points.height", {
          b27: params.bytes[27]!,
          ht: decimal(params.ht, 3, locale),
        }),
      ];
    case "curve":
      return [
        t(locale, "museum.squiggle.steps.curve.text", {
          end: params.spans + 1,
          last,
        }),
      ];
    case "discs":
      return [discParagraph(params, locale)];
    case "colour":
      return colourParagraphs(params, locale);
    case "type":
      return typeParagraphs(params, locale);
    case "finished":
      return [t(locale, "museum.squiggle.steps.finished.text")];
  }
}

/** An unread byte: 21 is never read; the others are heights past the end. */
function unreadDecision(
  params: SquiggleParams,
  index: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const value = params.bytes[index]!;
  if (index === 21) {
    return t(locale, "museum.squiggle.steps.decide.unread", { value });
  }
  return t(locale, "museum.squiggle.steps.decide.unreadHeight", {
    number: index,
    value,
    spans: params.spans,
    last: lastHeightByte(params),
  });
}

/** Byte 29: the spread, or the Hyper spread of 0.5. */
function spreadDecision(
  params: SquiggleParams,
  value: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (params.spread === 0.5) {
    return t(locale, "museum.squiggle.steps.decide.hyper", { value });
  }
  return t(locale, "museum.squiggle.steps.decide.spread", {
    value,
    spread: decimal(params.spread, 2, locale),
  });
}

/** Byte 28: the starting hue, which a reversed or wrapped run changes. */
function startHueDecision(
  params: SquiggleParams,
  value: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (params.reverse) {
    return t(locale, "museum.squiggle.steps.decide.startHueReverse", {
      value,
      first: hue(hueRun(params).first, locale),
    });
  }
  if (params.bytes[29] === 255) {
    return t(locale, "museum.squiggle.steps.decide.startHueWrap");
  }
  return t(locale, "museum.squiggle.steps.decide.startHue", { value });
}

/** What byte `index` decides, with its value and what follows from it. */
export function byteDecision(
  params: SquiggleParams,
  index: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const value = params.bytes[index]!;
  const role = byteRole(params, index);
  switch (role) {
    case "heights":
      return t(locale, "museum.squiggle.steps.decide.heights", {
        number: index,
        value,
        share: decimal((value / 255) * 100, 1, locale),
      });
    case "unread":
      return unreadDecision(params, index, locale);
    case "pipe":
      return t(
        locale,
        params.pipe
          ? "museum.squiggle.steps.decide.pipeOn"
          : "museum.squiggle.steps.decide.pipeOff",
        { value }
      );
    case "bold":
      return t(
        locale,
        params.bold
          ? "museum.squiggle.steps.decide.boldOn"
          : "museum.squiggle.steps.decide.boldOff",
        { value }
      );
    case "ribs":
      return t(
        locale,
        params.segmented
          ? "museum.squiggle.steps.decide.ribsOn"
          : "museum.squiggle.steps.decide.ribsOff",
        { value, div: params.div }
      );
    case "ribGrey":
      return t(
        locale,
        params.type === "Ribbed"
          ? "museum.squiggle.steps.decide.ribGrey"
          : "museum.squiggle.steps.decide.ribGreyUnused",
        { value }
      );
    case "segments":
      return t(locale, "museum.squiggle.steps.decide.segments", {
        value,
        segments: decimal(params.segments, 2, locale),
        spans: params.spans,
      });
    case "ht":
      return t(locale, "museum.squiggle.steps.decide.ht", {
        value,
        ht: decimal(params.ht, 3, locale),
      });
    case "spread":
      return spreadDecision(params, value, locale);
    case "startHue":
      return startHueDecision(params, value, locale);
    case "direction":
      return t(
        locale,
        params.reverse
          ? "museum.squiggle.steps.decide.reverse"
          : "museum.squiggle.steps.decide.forward",
        { value }
      );
    case "slinky":
      return t(
        locale,
        params.slinky
          ? "museum.squiggle.steps.decide.slinkyOn"
          : "museum.squiggle.steps.decide.slinkyOff",
        { value }
      );
  }
}

/** A grid cell's accessible name. */
export function byteCellLabel(
  params: SquiggleParams,
  index: number,
  original: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const value = params.bytes[index]!;
  const role = t(
    locale,
    `museum.squiggle.steps.role.${byteRole(params, index)}`
  );
  return value === original
    ? t(locale, "museum.squiggle.steps.bytes.cell", {
        number: index,
        value,
        role,
      })
    : t(locale, "museum.squiggle.steps.bytes.cellChanged", {
        number: index,
        value,
        original,
        role,
      });
}

/** "Changed from #6529: byte 24 set to 40." */
export function changedText(
  id: number,
  edits: Edits,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, "museum.squiggle.steps.changed.text", {
    id,
    changes: andList(
      editedBytes(edits).map((number) =>
        t(locale, "museum.squiggle.steps.changed.byte", {
          number,
          value: edits[number]!,
        })
      ),
      locale
    ),
  });
}

/** What the drawing shows, for screen readers. */
export function drawingLabel(
  options: {
    readonly id: number;
    readonly changed: boolean;
    readonly layers: Layers;
    readonly drawn: number;
    readonly total: number;
  },
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const shown = LAYER_IDS.filter((layer) => options.layers[layer]).map(
    (layer) => t(locale, `museum.squiggle.steps.layer.${layer}`).toLowerCase()
  );
  const layers =
    shown.length === 0
      ? t(locale, "museum.squiggle.steps.drawing.ground")
      : andList(shown, locale);
  const base = t(
    locale,
    options.changed
      ? "museum.squiggle.steps.drawing.changed"
      : "museum.squiggle.steps.drawing.token",
    { id: options.id, layers }
  );
  if (options.drawn >= options.total || !options.layers.discs) return base;
  const partial = t(locale, "museum.squiggle.steps.drawing.partial", {
    drawn: whole(options.drawn, locale),
    total: whole(options.total, locale),
  });
  return `${base} ${partial}`;
}

/** The heights' bytes, "162, 100, 69, …". */
export function heightBytes(params: SquiggleParams): string {
  return params.bytes.slice(0, lastHeightByte(params) + 1).join(", ");
}

/** The ground's grey at a background index, as the script cycles it. */
export function groundGrey(backgroundIndex: number): number {
  return BACKGROUND_GREYS[backgroundIndex % BACKGROUND_GREYS.length]!;
}
