import { render, screen } from "@testing-library/react";
import { loadLocaleMessages } from "@/i18n/messages";
import { formatPercent } from "@/i18n/format";
import { PollResultOption } from "@/components/waves/drops/poll/PollResultOption";
import { getVoteCountLabel } from "@/components/waves/drops/poll/WaveDropPoll.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));

describe("Localized poll results", () => {
  it.each([
    [1, "1 голос"],
    [2, "2 голоса"],
    [5, "5 голосов"],
    [11, "11 голосов"],
    [21, "21 голос"],
  ] as const)("selects the Russian form for %i", (count, expected) => {
    expect(getVoteCountLabel(count, "ru-RU")).toBe(expected);
  });

  it("identifies the selected option when voters are private", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
    const props = {
      label: "Bleu",
      votes: 2,
      totalVotes: 5,
      canShowVoters: false,
      isExpanded: false,
      isDimmed: false,
      showSelectionIndicator: true,
      onToggle: jest.fn(),
    };
    const { rerender } = render(<PollResultOption {...props} isSelected />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Votre vote.")).toBeInTheDocument();
    rerender(<PollResultOption {...props} isSelected={false} />);
    expect(screen.queryByText("Votre vote.")).toBeNull();
  });

  it("aligns Persian results to the start and isolates a mixed-direction option", async () => {
    await loadLocaleMessages("fa-IR");
    jest.mocked(useBrowserLocale).mockReturnValue("fa-IR");
    const label = "Wave 1 — آبی";
    render(
      <div dir="rtl" lang="fa-IR">
        <PollResultOption
          label={label}
          votes={2}
          totalVotes={5}
          canShowVoters
          isSelected
          isDimmed={false}
          isExpanded={false}
          showSelectionIndicator
          onToggle={jest.fn()}
        />
      </div>
    );
    const row = screen.getByRole("button", { expanded: false });
    expect(row).toHaveClass("tw-text-start");
    expect(row.firstElementChild).toHaveClass(
      "tw-start-0",
      "rtl:tw-origin-right"
    );
    expect(screen.getByText(label)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(formatPercent("fa-IR", 0.4, 0))).toHaveClass(
      "tw-text-end"
    );
  });

  it("announces the selection and localized action while keeping the percentage readable", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
    const props = {
      label: "Bleu",
      votes: 2,
      totalVotes: 5,
      canShowVoters: true,
      isSelected: true,
      isDimmed: false,
      showSelectionIndicator: true,
      onToggle: jest.fn(),
    };
    const { rerender } = render(
      <PollResultOption {...props} isExpanded={false} />
    );
    expect(
      screen.getByRole("button", {
        name: "Afficher les votants pour Bleu. 2 votes, 40 pour cent. Votre vote.",
        expanded: false,
      })
    ).toBeInTheDocument();
    expect(screen.getByText("40 %")).toBeInTheDocument();
    rerender(<PollResultOption {...props} isExpanded />);
    expect(
      screen.getByRole("button", {
        name: "Masquer les votants pour Bleu. 2 votes, 40 pour cent. Votre vote.",
        expanded: true,
      })
    ).toBeInTheDocument();
  });
});
