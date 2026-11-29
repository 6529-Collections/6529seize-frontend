import { asRecord, bodyOf, museumExt } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import sourced from "./data/public-collections.json";

/**
 * Public collections that hold an artist's work. An artist record states them
 * from release 3 on (`body.public_collections`, or the Museum's profile
 * block); for artists accessioned earlier, a sourced table in
 * `data/public-collections.json` (artist name → institutions) fills the gap.
 */

function names(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item;
      const object = asRecord(item);
      const name = object?.["name"] ?? object?.["label"] ?? object?.["institution"];
      return typeof name === "string" ? name : null;
    })
    .filter((name): name is string => name !== null && name.trim() !== "")
    .map((name) => name.trim());
}

function key(name: string): string {
  return name
    .normalize("NFKD")
    .replaceAll(/[\u0300-\u036f]/gu, "")
    .toLocaleLowerCase("en-US")
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();
}

const table = new Map(
  Object.entries(sourced as Record<string, unknown>).map(([name, value]) => [
    key(name),
    names(asRecord(value)?.["collections"] ?? value),
  ])
);

export function publicCollectionsFor(
  artistName: string,
  records: readonly OnchainMuseumRecord[]
): string[] {
  const recorded = records.flatMap((record) => [
    ...names(bodyOf(record)["public_collections"]),
    ...names(asRecord(museumExt(record)?.["profile"])?.["public_collections"]),
  ]);
  const found = recorded.length > 0 ? recorded : (table.get(key(artistName)) ?? []);
  return [...new Set(found)];
}
