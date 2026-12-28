import "@/i18n/namespaces/profile-cms-builder";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type { CmsValidationIssueV1 } from "@/lib/profile-cms/protocol/v1";

const MISSING_REFERENCE = "profileCms.builder.issue.missingReference";
const UNSAFE_URI = "profileCms.builder.issue.unsafeUri";
const INVALID_ADDRESS = "profileCms.builder.issue.invalidAddress";

const ISSUE_TEXTS = new Map<string, readonly MessageKey[]>([
  ["navigation.target_missing", ["profileCms.builder.issue.navigationTarget"]],
  [
    "signature.fixture_not_allowed",
    ["profileCms.builder.issue.fixtureSignature"],
  ],
  ["storage.fixture_not_allowed", ["profileCms.builder.issue.fixtureStorage"]],
  [
    "storage.s3_cannot_be_canonical",
    ["profileCms.builder.issue.canonicalStorage"],
  ],
  [
    "storage.decentralized_receipt_required",
    ["profileCms.builder.issue.decentralizedStorage"],
  ],
  ["integrity.payload_hash_mismatch", ["profileCms.builder.issue.payloadHash"]],
  ["integrity.package_hash_mismatch", ["profileCms.builder.issue.packageHash"]],
  [
    "build_manifest.route_count_mismatch",
    ["profileCms.builder.issue.routeCount"],
  ],
  [
    "build_manifest.asset_count_mismatch",
    ["profileCms.builder.issue.assetCount"],
  ],
  ["block.unknown_url_field", ["profileCms.builder.issue.unknownUrlField"]],
  ["media.fallback_required", ["profileCms.builder.issue.mediaFallback"]],
  ["route.reserved_root", ["profileCms.builder.issue.reservedRoute"]],
  ["signature.required", ["profileCms.builder.issue.requiredSignature"]],
  ["block.unknown_type", ["profileCms.builder.issue.unknownBlock"]],
  ["hash.invalid", ["profileCms.builder.issue.invalidHash"]],
  ["block.native_items_invalid", ["profileCms.builder.issue.itemsArray"]],
  ["block.native_item_invalid", ["profileCms.builder.issue.itemObject"]],
  [
    "block.gallery_item_unlisted",
    ["profileCms.builder.issue.galleryPlacement"],
  ],
  [
    "block.native_field_invalid",
    [
      "profileCms.builder.issue.stringFields",
      "profileCms.builder.issue.contactBoolean",
      "profileCms.builder.issue.mockupStyle",
    ],
  ],
  ["block.reference_missing", ["profileCms.builder.issue.sectionLink"]],
  ["route.duplicate_path", ["profileCms.builder.issue.duplicatePath"]],
  ["route.page_id.required", ["profileCms.builder.issue.requiredPageId"]],
  ["route.page_missing", ["profileCms.builder.issue.missingRoutePage"]],
  ["route.target_forbidden", ["profileCms.builder.issue.unexpectedTarget"]],
  ["route.target.required", ["profileCms.builder.issue.requiredTarget"]],
  ["route.page_id_forbidden", ["profileCms.builder.issue.unexpectedPageId"]],
  ["route.primary_missing", ["profileCms.builder.issue.primaryRoute"]],
  ["site.base_path_route_missing", ["profileCms.builder.issue.baseRoute"]],
  [
    "site.search_manifest_asset_missing",
    ["profileCms.builder.issue.searchAsset"],
  ],
  ["site.navigation_missing", ["profileCms.builder.issue.siteNavigation"]],
  ["page.route_missing", ["profileCms.builder.issue.pageRoute"]],
  ["source_packet.reference_missing", ["profileCms.builder.issue.pageSource"]],
  [
    "page.reference_missing",
    ["profileCms.builder.issue.pageReference", MISSING_REFERENCE],
  ],
  [
    "asset.reference_missing",
    ["profileCms.builder.issue.assetReference", MISSING_REFERENCE],
  ],
  ["nft_media_profile.reference_missing", [MISSING_REFERENCE]],
  ["deep_zoom.reference_missing", [MISSING_REFERENCE]],
  ["room.reference_missing", [MISSING_REFERENCE]],
  ["navigation.page_missing", [MISSING_REFERENCE]],
  ["taxonomy.page_missing", [MISSING_REFERENCE]],
  ["route.target_unsafe_uri", [UNSAFE_URI]],
  ["page.canonical_url_unsafe_uri", [UNSAFE_URI]],
  ["asset.unsafe_uri", [UNSAFE_URI]],
  ["nft_media_profile.metadata_uri_unsafe", [UNSAFE_URI]],
  ["deep_zoom.tile_uri_unsafe", [UNSAFE_URI]],
  ["navigation.unsafe_url", [UNSAFE_URI]],
  ["storage.unsafe_uri", [UNSAFE_URI]],
  ["block.unsafe_url", [UNSAFE_URI]],
  ["signature.signer_invalid", [INVALID_ADDRESS]],
  ["profile.primary_wallet_invalid", [INVALID_ADDRESS]],
  ["nft_media_profile.contract_invalid", [INVALID_ADDRESS]],
  ["nft_media_profile.owner_invalid", [INVALID_ADDRESS]],
]);

// Keep protocol output intact. Translate only known diagnostics matching both
// the code and source wording, preserving any embedded identifier verbatim.
export function getValidationIssueMessage(
  locale: SupportedLocale,
  issue: Pick<CmsValidationIssueV1, "code" | "message">
): string {
  const { code, message } = issue;
  if (locale === DEFAULT_LOCALE) return message;

  for (const key of ISSUE_TEXTS.get(code) ?? []) {
    const source = t(DEFAULT_LOCALE, key);
    const slot = source.indexOf("{value}");
    if (slot < 0) {
      if (message === source) return t(locale, key);
      continue;
    }
    const prefix = source.slice(0, slot);
    const suffix = source.slice(slot + "{value}".length);
    if (
      message.length >= prefix.length + suffix.length &&
      message.startsWith(prefix) &&
      message.endsWith(suffix)
    ) {
      const value = message.slice(
        prefix.length,
        message.length - suffix.length
      );
      return t(locale, key, { value });
    }
  }
  return message;
}
