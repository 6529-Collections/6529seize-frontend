import { render, screen } from "@testing-library/react";
import ModerationOriginalPostLink from "@/components/content-moderation/ModerationOriginalPostLink";
import { withoutLocaleDictionary } from "@/__tests__/utils/withoutLocaleDictionary";
import { getLocaleDictionary } from "@/i18n/localeDictionaries";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

it.each([
  "en-US",
  "en-GB",
  "fr-FR",
  "es-ES",
  "de-DE",
] satisfies SupportedLocale[])(
  "keeps new labels available in %s",
  async (locale) => {
    const overlay =
      locale === "en-US" ? undefined : getLocaleDictionary(locale);
    const labels = {
      "contentModeration.originalPost.open": "Open original post",
      "checks.action.RESOLVE_DELETED_REPORT": "Resolve reports — post deleted",
      "contentModeration.originalPost.deletedHelp":
        "Original post deleted. Saved evidence retained.",
      "checks.backToNeedsReview": "Back to Needs review",
      "checks.automatedOutcome": "Automated outcome: {outcome}",
    } as const;
    const checkLabels = (dictionary?: typeof overlay) => {
      for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
        expect(t(locale, key, { outcome: "Allowed" })).toBe(
          (dictionary?.[key] ?? labels[key]).replace("{outcome}", "Allowed")
        );
      }
    };
    checkLabels(overlay);
    await withoutLocaleDictionary(() => checkLabels());
  }
);

it.each([
  "https://example.com/foreign",
  "../outside",
  "wave?drop=other",
  "",
  null,
  "wave%2Foutside",
])("rejects an invalid snapshot Wave ID: %s", (waveId) => {
  render(
    <ModerationOriginalPostLink
      dropId="actual-drop"
      waveId={waveId}
      deleted={false}
    />
  );
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByText(/Original post link unavailable/)).toBeVisible();
});

it("rejects an invalid post ID instead of constructing a different destination", () => {
  render(
    <ModerationOriginalPostLink
      dropId="../other?drop=x"
      waveId="actual-wave"
      deleted={true}
    />
  );
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByText("Original post deleted.")).toBeVisible();
});

it("hides even a valid original link when the post is deleted", () => {
  render(
    <ModerationOriginalPostLink
      dropId="actual-drop"
      waveId="actual-wave"
      deleted={true}
      evidenceRetained={true}
    />
  );
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(
    screen.getByText("Original post deleted. Saved evidence retained.")
  ).toBeVisible();
});

it("does not promise retained evidence when it is unavailable", () => {
  render(
    <ModerationOriginalPostLink
      dropId="actual-drop"
      waveId="actual-wave"
      deleted={true}
      evidenceRetained={false}
    />
  );
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByText("Original post deleted.")).toBeVisible();
  expect(screen.queryByText(/Saved evidence retained/)).not.toBeInTheDocument();
});

it("encodes valid opaque IDs into the trusted relative route", () => {
  render(
    <ModerationOriginalPostLink
      dropId="actual:drop"
      waveId="actual:wave"
      deleted={false}
    />
  );
  expect(
    screen.getByRole("link", { name: "Open original post" })
  ).toHaveAttribute("href", "/waves/actual%3Awave?drop=actual%3Adrop");
});
