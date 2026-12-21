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
