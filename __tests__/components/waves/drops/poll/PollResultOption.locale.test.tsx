import { render, screen } from "@testing-library/react";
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
