import { OPENSEA_STORE_FRONT_CONTRACT } from "@/constants/constants";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import RememeAddComponent from "@/components/rememes/RememeAddComponent";
import type { NFT } from "@/entities/INFT";
import * as api from "@/services/6529api";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock the services
jest.mock("@/services/6529api");
const mockPostData = api.postData as jest.MockedFunction<typeof api.postData>;

// Mock wagmi
jest.mock("wagmi", () => ({
  useEnsName: jest.fn(() => ({
    isSuccess: false,
    data: null,
  })),
}));

// Mock helpers
jest.mock("@/helpers/Helpers", () => ({
  areEqualAddresses: jest.fn((a, b) => a?.toLowerCase() === b?.toLowerCase()),
  formatAddress: jest.fn(
    (address) => `${address?.slice(0, 6)}...${address?.slice(-4)}`
  ),
  isValidEthAddress: jest.fn((address) => /^0x[a-fA-F0-9]{40}$/.test(address)),
}));

// Mock next/image
jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ src, alt, width, height }: any) => (
    <img src={src} alt={alt} width={width} height={height} />
  ),
}));

describe("RememeAddComponent", () => {
  function makeMeme(id: number, contract: string): NFT {
    return {
      id,
      name: `The Memes #${id}`,
      description: `Test meme ${id}`,
      image: `test${id}.jpg`,
      contract,
      created_at: new Date("2024-01-01T00:00:00Z"),
      mint_price: 0,
      supply: 1,
      collection: "The Memes",
      token_type: "ERC1155",
      artist: "",
      artist_seize_handle: "",
      uri: "",
      icon: "",
      thumbnail: "",
      scaled: "",
      animation: "",
      market_cap: 0,
      floor_price: 0,
      total_volume_last_24_hours: 0,
      total_volume_last_7_days: 0,
      total_volume_last_1_month: 0,
      total_volume: 0,
      highest_offer: 0,
      tdh: 0,
      tdh__raw: 0,
      boosted_tdh: 0,
      tdh_rank: 0,
      hodl_rate: 0,
    };
  }

  const mockMemes = [
    makeMeme(1, "0x123"),
    makeMeme(2, "0x456"),
    makeMeme(11, "0x789"),
  ];

  const mockVerifiedRememe = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = () => {
    return render(
      <RememeAddComponent
        memes={mockMemes}
        verifiedRememe={mockVerifiedRememe}
      />
    );
  };

  it("renders with initial form fields", () => {
    renderComponent();

    expect(screen.getByText("Contract")).toBeTruthy();
    expect(screen.getByText("Token IDs")).toBeTruthy();
    expect(screen.getByPlaceholderText("0x...")).toBeTruthy();
    expect(screen.getByPlaceholderText(/1,2,3 or 1-3/)).toBeTruthy();
    expect(screen.getByText(/meme references/i)).toBeTruthy();
  });

  it("renders references dropdown with available memes", async () => {
    const user = userEvent.setup();
    renderComponent();

    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);

    expect(screen.getByText("#1 - The Memes #1")).toBeTruthy();
    expect(screen.getByText("#2 - The Memes #2")).toBeTruthy();
  });

  it("filters Meme references by number or name", async () => {
    const user = userEvent.setup();
    renderComponent();

    const search = screen.getByRole("combobox", {
      name: "Meme References",
    });
    await user.type(search, "#2");

    expect(screen.getByText("#2 - The Memes #2")).toBeTruthy();
    expect(screen.queryByText("#1 - The Memes #1")).toBeNull();

    await user.clear(search);
    await user.type(search, "1");
    expect(screen.getByText("#1 - The Memes #1")).toBeTruthy();
    expect(screen.queryByText("#11 - The Memes #11")).toBeNull();

    await user.clear(search);
    await user.type(search, "memes #1");
    expect(screen.getByText("#1 - The Memes #1")).toBeTruthy();
    expect(screen.queryByText("#2 - The Memes #2")).toBeNull();
  });

  it("adds and removes meme references", async () => {
    const user = userEvent.setup();
    renderComponent();

    // Add a reference
    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    expect(screen.getByText("Meme References (1)")).toBeTruthy();
    expect(screen.getByText("#1 - The Memes #1")).toBeTruthy();

    // Remove the reference
    const removeButton = screen.getByRole("button", {
      name: "Clear reference #1",
    });
    await user.click(removeButton);

    await waitFor(() => {
      expect(screen.getByText("Meme References")).toBeTruthy();
      // The reference should still exist in the dropdown, but not in the references list
      // Check that the text "Meme References (1)" is no longer present
      expect(screen.queryByText("Meme References (1)")).toBeNull();
    });
  });

  it("links an invalid token range to its error and clears it on edit", async () => {
    const user = userEvent.setup();
    renderComponent();
    await user.type(screen.getByRole("textbox", { name: "Contract" }), "0x123");
    const input = screen.getByRole("textbox", { name: "Token IDs" });
    await user.type(input, "1-1001");
    await user.click(screen.getByRole("combobox", { name: "Meme References" }));
    await user.click(screen.getByText("#1 - The Memes #1"));
    await user.click(screen.getByRole("button", { name: "Validate" }));
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/Invalid token ID/);
    expect(mockPostData).not.toHaveBeenCalled();
    await user.clear(input);
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("disables validate button when required fields are empty", () => {
    renderComponent();

    const validateButton = screen.getByRole("button", { name: /validate/i });
    expect(validateButton).toBeDisabled();
  });

  it("enables validate button when all required fields are filled", async () => {
    const user = userEvent.setup();
    renderComponent();

    // Fill contract address
    const contractInput = screen.getByPlaceholderText("0x...");
    await user.type(
      contractInput,
      "0x1234567890123456789012345678901234567890"
    );

    // Fill token IDs
    const tokenIdInput = screen.getByPlaceholderText(/1,2,3 or 1-3/);
    await user.type(tokenIdInput, "1,2,3");

    // Add a reference
    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    const validateButton = screen.getByRole("button", { name: /validate/i });
    expect(validateButton).toBeEnabled();
  });

  it("parses single token ID correctly", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: true,
        contract: { name: "Test Contract", contractDeployer: null },
        nfts: [{ tokenId: "1", name: "Test NFT", raw: { error: null } }],
      },
    });

    // Fill form
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1");

    // Add reference
    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    // Validate
    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(mockPostData).toHaveBeenCalledWith(
        expect.stringContaining("/api/rememes/validate"),
        expect.objectContaining({
          contract: "0x1234567890123456789012345678901234567890",
          token_ids: ["1"],
          references: [1],
        })
      );
      expect(
        screen.getByRole("button", { name: "Clear reference #1" })
      ).toBeDisabled();
    });
    expect(
      screen.getByRole("link", {
        name: "View token #1 on OpenSea in a new tab",
      })
    ).toHaveAttribute(
      "href",
      "https://opensea.io/assets/ethereum/0x1234567890123456789012345678901234567890/1"
    );
    expect(
      screen.queryByText("Some Token IDs are invalid")
    ).not.toBeInTheDocument();
  });

  it("encodes reserved characters in the OpenSea link path", async () => {
    const user = userEvent.setup();
    renderComponent();
    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: true,
        contract: { name: "Test Contract" },
        nfts: [{ tokenId: "1?foo#bar", raw: {} }],
      },
    });

    await user.type(screen.getByRole("textbox", { name: "Contract" }), "x/<y>");
    await user.type(screen.getByRole("textbox", { name: "Token IDs" }), "1");
    await user.type(
      screen.getByRole("combobox", { name: "Meme References" }),
      "#1"
    );
    await user.click(screen.getByText("#1 - The Memes #1"));
    await user.click(screen.getByRole("button", { name: "Validate" }));

    expect(
      await screen.findByRole("link", {
        name: "View token #1?foo#bar on OpenSea in a new tab",
      })
    ).toHaveAttribute(
      "href",
      "https://opensea.io/assets/ethereum/x%2F%3Cy%3E/1%3Ffoo%23bar"
    );
  });

  it("does not verify an incomplete valid response", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: { valid: true },
    });

    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1");
    await user.click(
      screen
        .getAllByRole("button")
        .find((button) => button.getAttribute("aria-expanded") === "false")!
    );
    await user.click(screen.getByText("#1 - The Memes #1"));
    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(mockVerifiedRememe).not.toHaveBeenCalled();
      expect(screen.queryByText("Verified")).toBeNull();
    });
  });

  it("parses comma-separated token IDs correctly", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: true,
        contract: { name: "Test Contract" },
        nfts: [
          { tokenId: "1", name: "Test NFT 1", raw: {} },
          { tokenId: "2", name: "Test NFT 2", raw: {} },
          { tokenId: "3", name: "Test NFT 3", raw: {} },
        ],
      },
    });

    // Fill form
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1,2,3");

    // Add reference
    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    // Validate
    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(mockPostData).toHaveBeenCalledWith(
        expect.stringContaining("/api/rememes/validate"),
        expect.objectContaining({
          token_ids: ["1", "2", "3"],
        })
      );
    });
  });

  it("parses range token IDs correctly", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: true,
        contract: { name: "Test Contract" },
        nfts: [
          { tokenId: "1", name: "Test NFT 1", raw: {} },
          { tokenId: "2", name: "Test NFT 2", raw: {} },
          { tokenId: "3", name: "Test NFT 3", raw: {} },
        ],
      },
    });

    // Fill form
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1-3");

    // Add reference
    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    // Validate
    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(mockPostData).toHaveBeenCalledWith(
        expect.stringContaining("/api/rememes/validate"),
        expect.objectContaining({
          token_ids: ["1", "2", "3"],
        })
      );
    });
  });

  it.each([
    ["0x1234567890123456789012345678901234567890", "Vérifié"],
    [
      OPENSEA_STORE_FRONT_CONTRACT,
      "Vérifié (OpenSea Shared Storefront Contract)",
    ],
  ])(
    "announces the verified contract in French for %s",
    async (contract, expected) => {
      const user = userEvent.setup();
      mockPostData.mockResolvedValue({
        status: 200,
        response: {
          valid: true,
          contract: { name: "Test Contract", contractDeployer: "0xdeployer" },
          nfts: [{ tokenId: "1", name: "Test NFT", raw: {} }],
        },
      });
      render(
        <RouteLanguageContext.Provider value="fr-FR">
          <RememeAddComponent
            memes={mockMemes}
            verifiedRememe={mockVerifiedRememe}
          />
        </RouteLanguageContext.Provider>
      );
      await user.type(screen.getByLabelText("Contrat"), contract);
      await user.type(screen.getByLabelText("IDs de jetons"), "1");
      await user.click(screen.getByRole("button", { name: "Références Meme" }));
      await user.click(screen.getByText("#1 - The Memes #1"));
      await user.click(screen.getByRole("button", { name: "Vérifier" }));
      const status = await screen.findByText(expected);
      expect(status).toHaveAttribute("role", "status");
      expect(mockVerifiedRememe).toHaveBeenCalledWith(
        expect.objectContaining({ valid: true }),
        [1]
      );
    }
  );

  it("displays verification success state", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: true,
        contract: { name: "Test Contract", contractDeployer: "0xdeployer" },
        nfts: [{ tokenId: "1", name: "Test NFT", raw: {} }],
      },
    });

    // Fill form and validate
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1");

    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Verified");
      expect(screen.getByText("Name: Test Contract")).toBeTruthy();
      expect(screen.getByText(/tokens/i)).toBeTruthy();
      expect(screen.getByText("#1 - Test NFT")).toBeTruthy();
    });
  });

  it("displays verification errors", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 400,
      response: {
        valid: false,
        error: "Contract not found",
      },
    });

    // Fill form and validate
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1");

    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(screen.getByText(/verification failed/i)).toBeTruthy();
      expect(screen.getByText("- Contract not found")).toBeTruthy();
    });
  });

  it("handles invalid token IDs", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: false,
        error: "Invalid token ID(s)",
        errors: ["Invalid token ID(s)"],
      },
    });

    // Fill form with invalid token IDs
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "invalid");

    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(screen.getByText(/verification failed/i)).toBeTruthy();
      expect(screen.getByText("- Invalid token ID(s)")).toBeTruthy();
    });
  });

  it("allows editing after verification", async () => {
    const user = userEvent.setup();
    renderComponent();

    mockPostData.mockResolvedValue({
      status: 200,
      response: {
        valid: true,
        contract: { name: "Test Contract" },
        nfts: [{ tokenId: "1", name: "Test NFT", raw: {} }],
      },
    });

    // Fill form and validate
    await user.type(
      screen.getByPlaceholderText("0x..."),
      "0x1234567890123456789012345678901234567890"
    );
    await user.type(screen.getByPlaceholderText(/1,2,3 or 1-3/), "1");

    const dropdownToggle = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-expanded") === "false");
    await user.click(dropdownToggle!);
    await user.click(screen.getByText("#1 - The Memes #1"));

    await user.click(screen.getByRole("button", { name: /validate/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Verified");
    });

    // Click edit
    await user.click(screen.getByRole("button", { name: /edit/i }));

    expect(screen.getByRole("button", { name: /validate/i })).toBeTruthy();
    expect(mockVerifiedRememe).toHaveBeenCalledWith(undefined, []);
  });
});
