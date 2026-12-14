import "@/i18n/namespaces/transactions";

import type { DoMany, DoPickItem } from "./entry";
import type { Parsed, Typed } from "./fieldValues";
import { EMPTY, P, say, textOf } from "./leafValues";
import { pickedItems, pickItemsProblems } from "./pickRules";

/**
 * Reading what a pick holds (entry.ts `DoField` "pick", and a file field's
 * items, which a pick offers the same way): the keys picked, held to the
 * pick rules (pickRules.ts), become the body's value, what it sets and
 * what the item picked carries for the entry (`found`).
 */

/** A stable key for a value, bigints included. */
export const pickKey = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    typeof v === "bigint" ? `${v.toString()}n` : v
  );

/**
 * The keys a pick holds: one, or several in the order picked. A file
 * field's items are picked the same way (kinds.ts FileTyped `picked`).
 */
export const pickedKeys = (typed: Typed): string[] => {
  if (Array.isArray(typed)) {
    return (typed as readonly Typed[]).map(textOf).filter((key) => key !== "");
  }
  const key = textOf(typed);
  return key === "" ? [] : [key];
};

/**
 * The items picked, by their keys, and what they set (pickRules.ts
 * pickedItems): one item, or several (`many`) listed in the items' order
 * ("any") or in the order picked ("ordered"). Items that are the entry's
 * own mistake (pickItemsProblems: no key, a key two share, an item of
 * several that sets other fields, an item that sets a field its field's
 * `fills` doesn't name, an item that carries `found` where its field
 * can't take it, as `foundTakes` says) are none to pick from, and the
 * field refuses; so does a pick offered nothing (null) for that reason.
 * An item that can't be picked now says why.
 */
export function pickedOf(
  typed: Typed,
  items: readonly DoPickItem[] | null,
  many: DoMany | undefined,
  fills: readonly string[],
  foundTakes: boolean
): Parsed {
  if (
    items === null ||
    pickItemsProblems(items, many, fills, foundTakes).length > 0
  ) {
    return { problem: { words: "transactions.doScreen.cantFill" } };
  }
  const keys = pickedKeys(typed);
  if (keys.length === 0) {
    return EMPTY;
  }
  const picked = pickedItems(items, keys, many);
  if ("problem" in picked) {
    const blocked = keys
      .map((key) => items.find((item) => item.key === key)?.unavailable)
      .find((why) => why !== undefined);
    return picked.problem === "unavailable" && blocked !== undefined
      ? { problem: blocked }
      : say(`${P}.pickOne`);
  }
  const chosen = picked.items;
  if (many === undefined) {
    const [item] = chosen;
    if (item === undefined) {
      return EMPTY;
    }
    return {
      value: item.value,
      ...(item.sets === undefined ? {} : { sets: item.sets }),
      ...(item.found === undefined ? {} : { found: item.found }),
    };
  }
  return { value: chosen.map((item) => item.value) };
}
