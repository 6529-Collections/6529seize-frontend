import { getValidationIssueMessage } from "@/components/profile-cms-builder/getValidationIssueMessage";
import { loadLocaleMessages, t } from "@/i18n/messages";

beforeAll(() => loadLocaleMessages("de-DE"));

it("translates the diagnostic while preserving an opaque path verbatim", () => {
  const value = "/A's/{value}/作品";
  const issue = {
    code: "route.duplicate_path",
    message: `Route path '${value}' appears more than once.`,
  };
  const translated = getValidationIssueMessage("de-DE", issue);
  expect(translated).not.toBe(issue.message);
  expect(translated).toContain(value);
  expect(translated).toBe(
    t("de-DE", "profileCms.builder.issue.duplicatePath", { value })
  );
  expect(getValidationIssueMessage("en-US", issue)).toBe(issue.message);
});

it("uses message text to distinguish diagnostics with a shared code", () => {
  expect(
    getValidationIssueMessage("de-DE", {
      code: "block.native_field_invalid",
      message: "The contact form setting must be a boolean.",
    })
  ).toBe(t("de-DE", "profileCms.builder.issue.contactBoolean"));
});

it.each([
  "page.reference_missing",
  "asset.reference_missing",
  "nft_media_profile.reference_missing",
  "deep_zoom.reference_missing",
  "room.reference_missing",
  "navigation.page_missing",
  "taxonomy.page_missing",
])("preserves the missing reference in %s", (code) => {
  const value = "item's/{value}/作品";
  const issue = { code, message: `Reference '${value}' does not exist.` };
  expect(getValidationIssueMessage("de-DE", issue)).toBe(
    `Die Referenz „${value}“ existiert nicht.`
  );
  expect(getValidationIssueMessage("en-US", issue)).toBe(issue.message);
});

it.each([
  "route.target_unsafe_uri",
  "page.canonical_url_unsafe_uri",
  "asset.unsafe_uri",
  "nft_media_profile.metadata_uri_unsafe",
  "deep_zoom.tile_uri_unsafe",
  "navigation.unsafe_url",
  "storage.unsafe_uri",
  "block.unsafe_url",
])("preserves the complete URI in %s", (code) => {
  const value = "example:Artwork/{value}?name=Test%20A#Part";
  const issue = { code, message: `Unsafe or unsupported URI '${value}'.` };
  expect(getValidationIssueMessage("de-DE", issue)).toBe(
    `Die URI „${value}“ ist unsicher oder wird nicht unterstützt.`
  );
  expect(getValidationIssueMessage("en-US", issue)).toBe(issue.message);
});

it.each([
  "signature.signer_invalid",
  "profile.primary_wallet_invalid",
  "nft_media_profile.contract_invalid",
  "nft_media_profile.owner_invalid",
])("preserves the address in %s", (code) => {
  const value = "0xAbCd";
  const issue = { code, message: `Invalid Ethereum address '${value}'.` };
  expect(getValidationIssueMessage("de-DE", issue)).toBe(
    `Die Ethereum-Adresse „${value}“ ist ungültig.`
  );
  expect(getValidationIssueMessage("en-US", issue)).toBe(issue.message);
});

it.each(["page", "asset"])(
  "still translates native %s reference errors",
  (kind) => {
    const code = `${kind}.reference_missing`;
    const message = `The ${kind} reference must identify an existing ${kind}.`;
    const key =
      kind === "page"
        ? "profileCms.builder.issue.pageReference"
        : "profileCms.builder.issue.assetReference";
    expect(getValidationIssueMessage("de-DE", { code, message })).toBe(
      t("de-DE", key)
    );
  }
);

it.each([
  ["page.reference_missing", "Reference 'x' does not exist. More details"],
  ["block.unsafe_url", "Reference 'x' does not exist."],
  ["signature.signer_invalid", "Invalid address 'x'."],
  ["unknown", "At least one signature is required."],
  ["signature.required", "A different server diagnostic."],
  [
    "route.duplicate_path",
    "Route path 'x' appears more than once. More details",
  ],
  ["route.duplicate_path", "Unknown path 'x' appears more than once."],
])("leaves unfamiliar %s diagnostics intact", (code, message) => {
  expect(getValidationIssueMessage("de-DE", { code, message })).toBe(message);
});
