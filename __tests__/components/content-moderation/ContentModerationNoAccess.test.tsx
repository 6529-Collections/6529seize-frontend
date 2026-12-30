import { t } from "@/i18n/messages";
import ContentModerationNoAccess from "@/components/content-moderation/ContentModerationNoAccess";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("ContentModerationNoAccess", () => {
  it.each(SUPPORTED_LOCALES)(
    "explains group and direct-profile access with a readable fallback in %s",
    (locale) => {
      render(<ContentModerationNoAccess locale={locale} />);
      expect(
        screen.getByRole("heading", {
          name: t(locale, "contentModeration.moderator.accessRequirement"),
        })
      ).toBeVisible();
      expect(
        screen.getByText(
          t(locale, "contentModeration.moderator.accessRecovery")
        )
      ).toBeVisible();
      expect(
        screen.getByRole("link", {
          name: t(locale, "contentModeration.moderator.goHome"),
        })
      ).toHaveAttribute("href", "/");
      expect(screen.queryByText(/redirecting/i)).not.toBeInTheDocument();
    }
  );

  it("lets the user choose when to leave using the keyboard", async () => {
    render(<ContentModerationNoAccess locale="en-US" />);
    await userEvent.tab();
    expect(screen.getByRole("link", { name: "Go home" })).toHaveFocus();
  });
});
