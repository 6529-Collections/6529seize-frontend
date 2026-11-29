import type { Hex } from "viem";
import { asRecord, familyOf, museumExt } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import type { CatalogueSource, RecordProof } from "./types";

/* Small readers over one verified record, shared by the catalogue builders. */

export type Rec = OnchainMuseumRecord;

const SEPOLIA_CHAIN_ID = 11155111;

export function numberOf(value: unknown): number | null {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+$/u.test(value)) return Number(value);
  return null;
}

export function hexOf(value: unknown): Hex | null {
  return typeof value === "string" && /^0x[0-9a-fA-F]+$/u.test(value)
    ? (value as Hex)
    : null;
}

export function stringOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export function isoDate(value: unknown): string | null {
  const text = stringOf(value);
  if (text === null || Number.isNaN(Date.parse(text))) return null;
  return text;
}

export function entityKind(record: Rec): string | null {
  return familyOf(record) === "PRV_ENTITY" ? (record.profile?.kind ?? null) : null;
}

export function localIdOf(record: Rec): string | null {
  return record.profile?.localId ?? null;
}

/** The Museum's profile block for a record: `ext.6529networkmuseum.profile`. */
export function museumProfile(record: Rec): Record<string, unknown> {
  return asRecord(museumExt(record)?.["profile"]) ?? {};
}

/** The address the GitHub-backed site gave this record, if any. */
export function oldRoute(record: Rec): string | null {
  const route = stringOf(museumExt(record)?.["canonical_route"]);
  return route?.startsWith("/museum/network") === true
    ? route.replace(/\/+$/u, "")
    : null;
}

export function lastSegment(route: string | null, prefix: string): string | null {
  if (route === null) return null;
  const marker = `/museum/network/${prefix}/`;
  if (!route.startsWith(marker)) return null;
  const rest = route.slice(marker.length);
  return rest === "" || rest.includes("/") ? null : decodeURIComponent(rest);
}

/** Where a record sits on the registry. */
export function proofOf(record: Rec): RecordProof {
  const version = record.version as unknown as Record<string, unknown>;
  return {
    subjectId: record.subjectId,
    recordType: record.recordType ?? familyOf(record),
    kind: record.profile?.kind ?? null,
    versionCount: record.versionCount,
    sequence: numberOf(version["sequence"]) ?? 0,
    releaseId: numberOf(version["releaseId"]),
    digest: record.computedDigest,
    cid: record.cidText,
    transactionHash: hexOf(version["transactionHash"] ?? version["txHash"]),
    blockNumber: numberOf(version["blockNumber"]),
  };
}

export function sourceOf(view: OnchainMuseumView): CatalogueSource {
  const { snapshot } = view;
  const registry = snapshot.registry as unknown as Record<string, unknown>;
  return {
    source: snapshot.source,
    chainId: SEPOLIA_CHAIN_ID,
    registryAddress: hexOf(registry["registry"]),
    blockNumber: numberOf(registry["blockNumber"]),
    blockTimestamp: numberOf(registry["blockTimestamp"]),
    records: snapshot.records.length,
    verified: snapshot.counts.verified,
    releases: snapshot.registry.releases.length,
    loadedAt: snapshot.loadedAt,
  };
}

export function uniqueBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item);
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

export function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replaceAll(/[̀-ͯ]/gu, "")
    .toLocaleLowerCase("en-US")
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();
}
