import { act, render, screen } from "@testing-library/react";
import React from "react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import ApprovalStatusBadge from "@/components/waves/approval/ApprovalStatusBadge";

describe("ApprovalStatusBadge", () => {
  it("renders approved text without an approval number", () => {
    render(<ApprovalStatusBadge approvedAt={1000} />);

    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.queryByText("Approved #1")).toBeNull();
    expect(
      screen.getByTitle("Approved on 1970-01-01T00:00:01.000Z")
    ).toBeInTheDocument();
  });

  it("translates the approval and keeps the exact UTC instant", () => {
    const view = render(<ApprovalStatusBadge approvedAt={1000} />);
    try {
      act(() => saveLanguagePreference("fr-FR"));
      const timestamp = "1970-01-01T00:00:01.000Z";
      const badge = screen.getByText(
        t("fr-FR", "waves.leaderboard.grid.status.approved")
      );
      expect(badge).toHaveAttribute("datetime", timestamp);
      expect(badge).toHaveAccessibleName(
        t("fr-FR", "waveResultsPanel.approvedAt", { timestamp })
      );
      view.rerender(<ApprovalStatusBadge approvedAt={Number.MAX_VALUE} />);
      expect(
        screen.getByTitle(t("fr-FR", "waves.leaderboard.grid.status.approved"))
      ).toBeVisible();
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });
});
