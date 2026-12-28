import { render, screen } from "@testing-library/react";
import { loadLocaleMessages } from "@/i18n/messages";
import { CompactTimeCountdown } from "@/components/waves/leaderboard/time/CompactTimeCountdown";

const baseTime = { days: 0, hours: 1, minutes: 2, seconds: 3 };

describe("CompactTimeCountdown", () => {
  it("renders the compact countdown with a complete accessible description", () => {
    render(<CompactTimeCountdown timeLeft={baseTime} locale="en-US" />);

    expect(
      screen.getByText("Next winner in 1 hour, 2 minutes, 3 seconds")
    ).toHaveClass("tw-sr-only");
    expect(screen.getByText("Next winner")).toBeInTheDocument();
    expect(screen.getByText("h")).toBeInTheDocument();
    expect(screen.getByText("m")).toBeInTheDocument();
    expect(screen.getByText("s")).toBeInTheDocument();
  });

  it("includes localized days with locale-aware pluralization", () => {
    render(
      <CompactTimeCountdown
        timeLeft={{ ...baseTime, days: 2 }}
        locale="fr-FR"
      />
    );

    expect(
      screen.getByText(
        "Prochain gagnant dans 2 jours, 1 heure, 2 minutes, 3 secondes"
      )
    ).toHaveClass("tw-sr-only");
    expect(screen.getByText("Prochain gagnant")).toBeInTheDocument();
  });

  it("keeps localized compact units separate from the spoken Russian plural forms", async () => {
    await loadLocaleMessages("ru-RU");
    render(
      <CompactTimeCountdown
        timeLeft={{ days: 2, hours: 5, minutes: 11, seconds: 22 }}
        locale="ru-RU"
        descriptionId="when"
      />
    );
    const spoken = screen.getByText(
      "Следующий победитель через 2 дня, 5 часов, 11 минут, 22 секунды"
    );
    expect(spoken).toHaveAttribute("id", "when");
    expect(spoken).toHaveClass("tw-sr-only");
    const display = screen.getByText("мин").closest('[aria-hidden="true"]');
    expect(display).toHaveTextContent("2д5ч11мин22с");
  });

  it("uses the selected language for visible units and omits zero days", async () => {
    await loadLocaleMessages("ja-JP");
    render(<CompactTimeCountdown timeLeft={baseTime} locale="ja-JP" />);
    const display = screen.getByText("時間").closest('[aria-hidden="true"]');
    expect(display).toHaveTextContent(/^1時間2分3秒$/);
    expect(screen.queryByText("日")).not.toBeInTheDocument();
  });
});
