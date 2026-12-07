import type { Hex } from "viem";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { asRecord } from "@/lib/museum/onchain/fields";
import { stringOf } from "./recordFields";
import type { CataloguePlatformProject } from "./types";

/*
 * The platform project a record's profile names (`platform_project`), read
 * defensively: a field that is absent or malformed gives null, an optional
 * part that is malformed is left out, and keys the site does not know are
 * ignored.
 */

const locale = DEFAULT_LOCALE;

/** A CAIP-10 account on an EVM chain: `eip155:<chain id>:0x<40 hex digits>`. */
const EVM_ACCOUNT = /^eip155:(\d{1,15}):(0x[0-9a-fA-F]{40})$/u;

/** Art Blocks' heritage status for a project in a Curated Series: "curated series 1". */
const CURATED_SERIES = /^curated series (\d{1,4})$/iu;

/** Art Blocks verticals the site names in its own words. */
const VERTICAL_KEYS: ReadonlyMap<string, MessageKey> = new Map([
  ["curated", "museum.catalogue.project.category.curated"],
  ["playground", "museum.catalogue.project.category.playground"],
  ["studio", "museum.catalogue.project.category.studio"],
  ["flex", "museum.catalogue.project.category.flex"],
]);

/** Verticals whose display name Art Blocks already writes for visitors. */
const VERTICALS_AS_GIVEN: ReadonlySet<string> = new Set([
  "artblocksxbrightmoments",
]);

/** Each word's first letter in upper case; the rest as written. */
function titleCase(text: string): string {
  return text
    .split(/(\s+)/u)
    .map((word) => word.charAt(0).toLocaleUpperCase(locale) + word.slice(1))
    .join("");
}

/**
 * The visitor's label for an Art Blocks vertical: the site's word for a
 * vertical it knows, the display name as given for a collaboration whose
 * name Art Blocks writes in full, and otherwise the display name in title
 * case. Null when nothing names the category.
 */
export function artBlocksCategory(
  verticalName: string | null,
  displayName: string | null
): string | null {
  const vertical = verticalName?.toLowerCase() ?? null;
  const key = vertical === null ? undefined : VERTICAL_KEYS.get(vertical);
  if (key !== undefined) return t(locale, key);
  if (displayName === null) return null;
  return vertical !== null && VERTICALS_AS_GIVEN.has(vertical)
    ? displayName
    : titleCase(displayName);
}

/** "Curated Series 1" from a heritage status of `curated series 1`; null otherwise. */
function curatedSeriesOf(status: string | null): string | null {
  const number = status === null ? undefined : CURATED_SERIES.exec(status)?.[1];
  return number === undefined
    ? null
    : t(locale, "museum.catalogue.project.curatedSeries", {
        number: String(Number(number)),
      });
}

/** A project number: a whole number from zero, or one written as digits. */
function projectIdOf(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  const digits = typeof value === "string" ? value.trim() : "";
  return /^\d{1,15}$/u.test(digits) ? Number(digits) : null;
}

/**
 * The platform project a profile's `platform_project` field states, or null
 * when the field is absent, does not establish a project, or lacks a
 * platform, an EVM contract or a project number.
 */
export function platformProjectOf(
  field: unknown
): CataloguePlatformProject | null {
  const project = asRecord(field);
  if (project === null) return null;
  if (stringOf(project["status"]) === "not_established") return null;
  const platform = stringOf(project["platform"]);
  const contract = stringOf(project["contract"]);
  const account = contract === null ? null : EVM_ACCOUNT.exec(contract);
  const projectId = projectIdOf(project["project_id"]);
  if (platform === null || contract === null || projectId === null) {
    return null;
  }
  const chain = account?.[1];
  const address = account?.[2];
  if (chain === undefined || address === undefined) return null;
  const chainId = Number(chain);
  if (chainId === 0) return null;
  const artBlocks = asRecord(project["art_blocks"]);
  return {
    platform,
    contract,
    address: address.toLowerCase() as Hex,
    chainId,
    contractName: stringOf(project["contract_name"]),
    projectId,
    category:
      artBlocks === null
        ? null
        : artBlocksCategory(
            stringOf(artBlocks["vertical_name"]),
            stringOf(artBlocks["vertical_display_name"])
          ),
    ab500: artBlocks?.["ab500"] === true,
    heritageSeries: curatedSeriesOf(
      stringOf(artBlocks?.["heritage_curation_status"])
    ),
  };
}
