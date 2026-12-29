import UserPageCollectedCard from "@/components/user/collected/cards/UserPageCollectedCard";
import type { CollectedCard } from "@/entities/IProfile";
import { CollectedCollectionType } from "@/entities/IProfile";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { ContractType } from "@/types/enums";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ImgHTMLAttributes } from "react";

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ alt = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) => (
    <img {...props} alt={alt} />
  ),
}));

const memeCard: CollectedCard = {
  collection: CollectedCollectionType.MEMES,
  token_id: 1,
  token_name: "Card",
  img: "/img.png",
  tdh: 2,
  rank: 3,
  seized_count: 1,
  szn: null,
};

describe("UserPageCollectedCard", () => {
  it("keeps the original title and puts the balance beside the collection and number", () => {
    render(
      <UserPageCollectedCard
        card={{
          ...memeCard,
          token_name: "NATURE OF THE BEAST",
          token_id: 593,
          seized_count: 20,
          tdh: 10_623,
          rank: 219,
        }}
        contractType={ContractType.ERC1155}
        showDataRow
        copiesMax={20}
        onToggle={jest.fn()}
        onIncQty={jest.fn()}
        onDecQty={jest.fn()}
      />
    );
    const title = screen.getByRole("heading", { name: "NATURE OF THE BEAST" });
    const collection = title.nextElementSibling;
    expect(collection).toContainElement(screen.getByText("The Memes"));
    expect(collection).toContainElement(screen.getByText("#593"));
    expect(collection).toContainElement(screen.getByText("20x"));
    const metrics = collection?.nextElementSibling;
    expect(metrics).toHaveTextContent("10,623 TDH");
    expect(metrics).toHaveTextContent("Rank 219");
  });

  it("keeps the artist card's media badge and original caption order", () => {
    render(
      <UserPageCollectedCard
        variant="artist"
        mediaBadge={<span>Video</span>}
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow
        copiesMax={1}
        onToggle={jest.fn()}
        onIncQty={jest.fn()}
        onDecQty={jest.fn()}
      />
    );
    const nameRow = screen.getByRole("heading").parentElement;
    expect(nameRow?.previousElementSibling).toHaveTextContent("The Memes");
    expect(nameRow).toContainElement(screen.getByText("Video"));
    expect(nameRow).toContainElement(screen.getByText("1x"));
    expect(nameRow?.nextElementSibling).toHaveTextContent("#1");
  });

  it("shows data row and seized count for memes", () => {
    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("TDH")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Rank")).toHaveTextContent("Rank 3");
    expect(
      screen.getByText((content, element) => {
        const text = element?.textContent?.replaceAll(" ", "").trim() || "";
        return /^1\s*x$/.test(text);
      })
    ).toBeInTheDocument();
  });

  it("shows a dash instead of rank zero when rank data is missing", () => {
    render(
      <UserPageCollectedCard
        card={{ ...memeCard, rank: null }}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    expect(screen.getByText("Rank")).toHaveTextContent(/^Rank -$/);
  });

  it("hides seized count for zero balance by default", () => {
    render(
      <UserPageCollectedCard
        card={{ ...memeCard, seized_count: 0 }}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    expect(
      screen.queryByText((_, element) => {
        const text = element?.textContent?.replaceAll(" ", "").trim() || "";
        return /^0\s*x$/.test(text);
      })
    ).not.toBeInTheDocument();
  });

  it("shows seized count for zero balance when showZeroSeizedCount is enabled", () => {
    render(
      <UserPageCollectedCard
        card={{ ...memeCard, seized_count: 0 }}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        showZeroSeizedCount={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    expect(
      screen.getByText((_, element) => {
        const text = element?.textContent?.replaceAll(" ", "").trim() || "";
        return /^-\s*x$/.test(text);
      })
    ).toBeInTheDocument();
  });

  it("handles memelab collection", () => {
    const card: CollectedCard = {
      ...memeCard,
      collection: CollectedCollectionType.MEMELAB,
      seized_count: 0,
      szn: null,
    };
    render(
      <UserPageCollectedCard
        card={card}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={0}
      />
    );
    expect(screen.getAllByText("N/A")).toHaveLength(2);
    expect(screen.getByText("Rank")).toHaveTextContent("Rank N/A");
  });

  it("translates unavailable card values and the rank containing them", async () => {
    const locale = "es-ES";
    await loadLocaleMessages(locale);
    render(
      <UserPageCollectedCard
        card={{ ...memeCard, collection: CollectedCollectionType.MEMELAB }}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        onToggle={jest.fn()}
        onIncQty={jest.fn()}
        onDecQty={jest.fn()}
        copiesMax={0}
        locale={locale}
      />
    );
    const rank = t(locale, "theMemes.detail.art.values.notAvailable");
    expect(rank).not.toBe("N/A");
    expect(screen.getAllByText(rank)).toHaveLength(2);
    expect(screen.getByRole("link")).toHaveTextContent(
      t(locale, "transfer.card.rank", { rank })
    );
  });

  it("calls onToggle when selection button is clicked in select mode", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    const selectButton = screen.getByTitle("Select");
    const control = screen.getByRole("button", {
      name: "Select NFT for transfer",
    });
    expect(control).toContainElement(selectButton);
    expect(control).toHaveAccessibleDescription("Card #1");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await user.click(selectButton);

    expect(mockOnToggle).toHaveBeenCalledTimes(1);
  });

  it("keeps keyboard focus on the same artwork when selection changes", async () => {
    const user = userEvent.setup();
    const props = {
      card: memeCard,
      contractType: ContractType.ERC1155,
      showDataRow: true,
      interactiveMode: "select" as const,
      onToggle: jest.fn(),
      onIncQty: jest.fn(),
      onDecQty: jest.fn(),
      copiesMax: 2,
    };
    const { rerender } = render(<UserPageCollectedCard {...props} />);
    await user.tab();
    expect(
      screen.getByRole("button", {
        name: "Select NFT for transfer",
      })
    ).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(props.onToggle).toHaveBeenCalledTimes(1);
    rerender(<UserPageCollectedCard {...props} selected qtySelected={1} />);
    const decrease = screen.getByRole("button", { name: "Decrease quantity" });
    expect(decrease).toHaveFocus();
    expect(decrease).toHaveAccessibleDescription("Card #1");
    await user.keyboard(" ");
    expect(props.onDecQty).toHaveBeenCalledTimes(1);
    expect(props.onToggle).toHaveBeenCalledTimes(2);
    rerender(<UserPageCollectedCard {...props} />);
    expect(
      screen.getByRole("button", {
        name: "Select NFT for transfer",
      })
    ).toHaveFocus();
  });

  it("calls onToggle when card is clicked in select mode", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    const card = screen.getByRole("button", {
      name: "Select NFT for transfer",
    });
    await user.click(card);

    expect(mockOnToggle).toHaveBeenCalledTimes(1);
  });

  it("calls onToggle when Enter key is pressed on card in select mode", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    const card = screen.getByRole("button", {
      name: "Select NFT for transfer",
    });
    card.focus();
    await user.keyboard("{Enter}");

    expect(mockOnToggle).toHaveBeenCalledTimes(1);
  });

  it("calls onToggle when Space key is pressed on card in select mode", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    const card = screen.getByRole("button", {
      name: "Select NFT for transfer",
    });
    card.focus();
    await user.keyboard(" ");

    expect(mockOnToggle).toHaveBeenCalledTimes(1);
  });

  it("calls onIncQty when increment button is clicked for ERC1155", async () => {
    const user = userEvent.setup();
    const mockOnIncQty = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={() => {}}
        onIncQty={mockOnIncQty}
        onDecQty={() => {}}
        copiesMax={5}
        qtySelected={1}
      />
    );

    const incButton = screen.getByLabelText("Increase quantity");
    await user.click(incButton);

    expect(mockOnIncQty).toHaveBeenCalledTimes(1);
  });

  it("calls onDecQty when decrement button is clicked for ERC1155", async () => {
    const user = userEvent.setup();
    const mockOnDecQty = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={mockOnDecQty}
        copiesMax={5}
        qtySelected={2}
      />
    );

    const decButton = screen.getByLabelText("Decrease quantity");
    await user.click(decButton);

    expect(mockOnDecQty).toHaveBeenCalledTimes(1);
  });

  it("disables increment button when qtySelected equals copiesMax", () => {
    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={3}
        qtySelected={3}
      />
    );

    const incButton = screen.getByLabelText("Increase quantity");
    expect(incButton).toBeDisabled();
  });

  it("calls onToggle when deselect button is clicked for ERC721", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC721}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    const deselectButton = screen.getByLabelText("Deselect");
    await user.click(deselectButton);

    expect(mockOnToggle).toHaveBeenCalledTimes(1);
  });

  it("shows 'Not owned by your connected wallet' when copiesMax is 0", () => {
    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={0}
      />
    );

    expect(
      screen.getByText("Not owned by your connected wallet")
    ).toBeInTheDocument();
  });

  it("shows loading state when isTransferLoading is true", () => {
    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={0}
        isTransferLoading={true}
      />
    );

    expect(screen.getByText("Loading")).toBeInTheDocument();
  });

  it("renders as Link when interactiveMode is not select", () => {
    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="link"
        onToggle={() => {}}
        onIncQty={() => {}}
        onDecQty={() => {}}
        copiesMax={1}
      />
    );

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/the-memes/1");
    expect(link).toHaveAttribute("data-profile-action", "Open artwork");
  });

  it.each([
    [CollectedCollectionType.MEMES, "/the-memes/1", "memes"],
    [CollectedCollectionType.GRADIENTS, "/6529-gradient/1", "gradients"],
    [CollectedCollectionType.NEXTGEN, "/nextgen/token/1", "nextgen"],
    [CollectedCollectionType.MEMELAB, "/meme-lab/1", "memelab"],
  ])(
    "includes the profile collected return target for %s cards",
    (collection, expectedPath, anchorCollection) => {
      render(
        <UserPageCollectedCard
          card={{ ...memeCard, collection }}
          contractType={ContractType.ERC721}
          showDataRow={true}
          interactiveMode="link"
          onToggle={() => {}}
          onIncQty={() => {}}
          onDecQty={() => {}}
          copiesMax={1}
          returnTo="/Shelby/collected?page=3"
        />
      );

      const href = screen.getByRole("link").getAttribute("href");
      const url = new URL(href ?? "", "https://6529.io");
      expect(url.pathname).toBe(expectedPath);
      expect(url.searchParams.get("returnTo")).toBe(
        `/Shelby/collected?page=3#collected-card-${anchorCollection}-1`
      );
    }
  );

  it("calls onToggle and onDecQty when decrementing from qtySelected 1 for ERC1155", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();
    const mockOnDecQty = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={mockOnDecQty}
        copiesMax={5}
        qtySelected={1}
      />
    );

    const decButton = screen.getByLabelText("Decrease quantity");
    await user.click(decButton);

    expect(mockOnDecQty).toHaveBeenCalledTimes(1);
    expect(mockOnToggle).toHaveBeenCalledTimes(1);
  });

  it("does not call onToggle when decrementing from qtySelected > 1 for ERC1155", async () => {
    const user = userEvent.setup();
    const mockOnToggle = jest.fn();
    const mockOnDecQty = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={mockOnToggle}
        onIncQty={() => {}}
        onDecQty={mockOnDecQty}
        copiesMax={5}
        qtySelected={3}
      />
    );

    const decButton = screen.getByLabelText("Decrease quantity");
    await user.click(decButton);

    expect(mockOnDecQty).toHaveBeenCalledTimes(1);
    expect(mockOnToggle).not.toHaveBeenCalled();
  });

  it("does not call onIncQty when qtySelected equals copiesMax", async () => {
    const user = userEvent.setup();
    const mockOnIncQty = jest.fn();

    render(
      <UserPageCollectedCard
        card={memeCard}
        contractType={ContractType.ERC1155}
        showDataRow={true}
        interactiveMode="select"
        selected={true}
        onToggle={() => {}}
        onIncQty={mockOnIncQty}
        onDecQty={() => {}}
        copiesMax={3}
        qtySelected={3}
      />
    );

    const incButton = screen.getByLabelText("Increase quantity");
    await user.click(incButton);

    expect(mockOnIncQty).not.toHaveBeenCalled();
  });
});
