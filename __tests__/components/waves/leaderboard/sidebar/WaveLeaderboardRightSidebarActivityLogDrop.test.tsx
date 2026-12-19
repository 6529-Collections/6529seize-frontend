import { render, screen, fireEvent } from "@testing-library/react";
import { WaveLeaderboardRightSidebarActivityLogDrop } from "@/components/waves/leaderboard/sidebar/WaveLeaderboardRightSidebarActivityLogDrop";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

function setup() {
  const onDropClick = jest.fn();
  render(
    <WaveLeaderboardRightSidebarActivityLogDrop onDropClick={onDropClick} />
  );
  return onDropClick;
}

describe("WaveLeaderboardRightSidebarActivityLogDrop", () => {
  it.each(["en-US", "fr-FR"] as const)(
    "resolves its accessible label and title in %s",
    (locale) => {
      jest.mocked(useBrowserLocale).mockReturnValueOnce(locale);
      setup();
      const label = t(
        locale,
        "waves.sidebar.rightPanel.activity.openDropAriaLabel"
      );
      if (locale === "en-US") expect(label).toBe("View drop in chat");
      expect(screen.getByRole("button", { name: label })).toHaveAttribute(
        "title",
        label
      );
    }
  );

  it("calls the activity log drop handler", () => {
    const onClick = setup();
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
