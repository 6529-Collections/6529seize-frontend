import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { TitleProvider } from "@/contexts/TitleContext";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import RememeAddPage from "@/components/rememes/RememeAddPage";
import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";

// Mock Next.js Image component
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => (
    <img {...props} alt={props.alt ?? "rememe-add-page"} />
  ),
}));

// Mock wagmi hooks
jest.mock("wagmi", () => ({
  useSignMessage: jest.fn(),
}));

// Mock components
jest.mock("@/components/rememes/RememeAddComponent", () => {
  const React = require("react");
  return function MockRememeAddComponent(props: any) {
    const [verified, setVerified] = React.useState(false);
    return (
      <div data-testid="rememe-add-component">
        <button
          onClick={() => {
            props.verifiedRememe(
              {
                valid: true,
                contract: {
                  address: "0xtest",
                  contractDeployer: "0xdeployer",
                },
                nfts: [{ tokenId: "1", name: "Test NFT" }],
              },
              [1, 2]
            );
            setVerified(true);
          }}
        >
          Verify Rememe
        </button>
        {verified && props.verifiedAction}
      </div>
    );
  };
});

jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: (props: any) => (
    <svg data-testid={props["data-testid"] || props.icon.iconName} />
  ),
}));

// Mock hooks and contexts
jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));

jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettings: jest.fn(),
}));

// Mock API services
jest.mock("@/services/6529api", () => ({
  fetchUrl: jest.fn(),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock("@/services/auth/auth.utils", () => ({
  getStagingAuth: jest.fn().mockReturnValue(null),
}));

jest.mock("@/helpers/Helpers", () => ({
  areEqualAddresses: jest.fn((a, b) => a?.toLowerCase() === b?.toLowerCase()),
  numberWithCommas: jest.fn((n) => n.toLocaleString("en-US")),
}));

// Get mocked functions
const mockUseSignMessage = require("wagmi").useSignMessage as jest.Mock;
const mockUseAuth = require("@/components/auth/Auth").useAuth as jest.Mock;
const mockUseSeizeConnectContext =
  require("@/components/auth/SeizeConnectContext")
    .useSeizeConnectContext as jest.Mock;
const mockUseSeizeSettings = require("@/contexts/SeizeSettingsContext")
  .useSeizeSettings as jest.Mock;
const mockFetchUrl = require("@/services/6529api").fetchUrl as jest.Mock;
const mockCommonApiFetch = require("@/services/api/common-api")
  .commonApiFetch as jest.Mock;

// Some jsdom versions expose window.location as non-configurable.
try {
  Object.defineProperty(window, "location", {
    writable: true,
    value: { reload: jest.fn() },
  });
} catch {
  // Keep the existing location object; tests below avoid depending on reload.
}

const renderComponent = () => {
  return render(
    <TitleProvider>
      <RememeAddPage />
    </TitleProvider>
  );
};

const rerenderComponent = (rerender: ReturnType<typeof render>["rerender"]) => {
  rerender(
    <TitleProvider>
      <RememeAddPage />
    </TitleProvider>
  );
};

const mockEligibleProfile = () => {
  mockUseAuth.mockReturnValue({
    connectedProfile: { consolidation_key: "test-key", tdh: 10000 },
  });
};

const verifyAndClickAddRememe = async () => {
  fireEvent.click(screen.getByText("Verify Rememe"));
  await waitFor(() => {
    expect(screen.getByText("Add Rememe")).not.toBeDisabled();
  });
  fireEvent.click(screen.getByText("Add Rememe"));
};

describe("RememeAddPage", () => {
  const defaultSignMessage = {
    signMessage: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isSuccess: false,
    isError: false,
    data: null,
    error: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockUseSignMessage.mockReturnValue(defaultSignMessage);
    mockUseAuth.mockReturnValue({ connectedProfile: null });
    mockUseSeizeConnectContext.mockReturnValue({
      address: "0x123",
      isConnected: true,
      seizeConnect: jest.fn(),
      seizeConnectOpen: false,
    });
    mockUseSeizeSettings.mockReturnValue({
      seizeSettings: { rememes_submission_tdh_threshold: 6942 },
    });
    mockFetchUrl.mockResolvedValue({ data: [] });
    globalThis.fetch = jest.fn().mockResolvedValue({
      status: 201,
      json: jest.fn().mockResolvedValue({
        contract: { address: "0xcontract" },
        nfts: [{ tokenId: "1", name: "Test NFT", raw: {} }],
      }),
    });
  });

  it("renders page with logo and basic content", () => {
    renderComponent();

    expect(screen.getByAltText("ReMemes", { exact: true })).toBeInTheDocument();
    expect(
      screen.getByText(/Please use this page to only add ReMemes/)
    ).toBeInTheDocument();
    expect(screen.getByText("view requirements")).toBeInTheDocument();
    expect(screen.getByText("Submission Requirements:")).toBeInTheDocument();
  });

  it("shows connect wallet button when not connected", () => {
    mockUseSeizeConnectContext.mockReturnValue({
      address: null,
      isConnected: false,
      seizeConnect: jest.fn(),
      seizeConnectOpen: false,
    });

    renderComponent();
    fireEvent.click(screen.getByText("Verify Rememe"));

    expect(screen.getByText("Connect Wallet")).toBeInTheDocument();
  });

  it("shows connecting state when wallet connection is pending", () => {
    mockUseSeizeConnectContext.mockReturnValue({
      address: null,
      isConnected: false,
      seizeConnect: jest.fn(),
      seizeConnectOpen: true,
    });

    renderComponent();
    fireEvent.click(screen.getByText("Verify Rememe"));

    expect(screen.getByText("Connecting...")).toBeInTheDocument();
  });

  it("shows add rememe only after validation when connected", () => {
    renderComponent();

    expect(screen.queryByText("Add Rememe")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Verify Rememe"));
    expect(screen.getByText("Add Rememe")).toBeInTheDocument();
  });

  it("shows TDH requirement check for non-deployer", async () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: { consolidation_key: "test-key", tdh: 10000 },
    });

    renderComponent();

    // Verify rememe to trigger checklist
    fireEvent.click(screen.getByText("Verify Rememe"));

    await waitFor(() => {
      expect(
        screen.getByText(/You need 6,942 TDH to add this Rememe/)
      ).toBeInTheDocument();
    });
  });

  it("shows deployer privilege when user is contract deployer", async () => {
    mockUseSeizeConnectContext.mockReturnValue({
      address: "0xdeployer",
      isConnected: true,
      seizeConnect: jest.fn(),
      seizeConnectOpen: false,
    });

    renderComponent();

    // Verify rememe to trigger checklist
    fireEvent.click(screen.getByText("Verify Rememe"));

    await waitFor(() => {
      expect(
        screen.getByText("Rememe can be added (Rememe Contract Deployer)")
      ).toBeInTheDocument();
    });
  });

  it("shows a real zero without requesting the legacy breakdown", async () => {
    mockUseAuth.mockReturnValue({ connectedProfile: { tdh: 0 } });
    renderComponent();
    fireEvent.click(screen.getByText("Verify Rememe"));
    expect(await screen.findByText(/you have 0 TDH/)).toBeInTheDocument();
    expect(mockCommonApiFetch).not.toHaveBeenCalled();
  });

  it("handles successful TDH check", async () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: { consolidation_key: "test-key", tdh: 10000 },
    });

    renderComponent();

    // Verify rememe to trigger checklist
    fireEvent.click(screen.getByText("Verify Rememe"));

    // Wait for the TDH message to appear first
    await waitFor(
      () => {
        expect(screen.getByText(/you have 10,000 TDH/)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Then check for the check-circle icon
    expect(screen.getByTestId("check-circle")).toBeInTheDocument();
  });

  it("handles signing message flow", async () => {
    const mockSignMessage = jest.fn();
    mockUseSignMessage.mockReturnValue({
      ...defaultSignMessage,
      signMessage: mockSignMessage,
    });

    mockUseAuth.mockReturnValue({
      connectedProfile: { consolidation_key: "test-key", tdh: 10000 },
    });

    renderComponent();

    // Verify rememe first
    fireEvent.click(screen.getByText("Verify Rememe"));

    await waitFor(() => {
      expect(screen.getByText("Add Rememe")).not.toBeDisabled();
    });

    fireEvent.click(screen.getByText("Add Rememe"));

    expect(mockSignMessage).toHaveBeenCalledWith({
      message: expect.stringContaining("Action: add_rememe"),
    });
    const signedMessage = mockSignMessage.mock.calls[0][0].message;
    expect(signedMessage).toEqual(expect.stringContaining("6529 Action"));
    expect(signedMessage).toEqual(expect.stringContaining("Wallet: 0x123"));
    expect(signedMessage).toEqual(expect.stringContaining("Payload Hash:"));
    expect(signedMessage).toEqual(
      expect.stringContaining(
        "Purpose: Sign this message to add a 6529 ReMeme."
      )
    );
  });

  it("shows signing state when message is pending", () => {
    mockUseSignMessage.mockReturnValue({
      ...defaultSignMessage,
      isPending: true,
    });

    renderComponent();

    expect(screen.getByText("Signing Message")).toBeInTheDocument();
  });

  it("shows submitting state during submission", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    (globalThis.fetch as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                status: 201,
                json: jest.fn().mockResolvedValue({}),
              }),
            100
          );
        })
    );

    const { rerender } = renderComponent();

    await verifyAndClickAddRememe();
    expect(signMessageMock.signMessage).toHaveBeenCalled();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isSuccess: true,
      data: "signature",
    });
    rerenderComponent(rerender);

    await waitFor(() => {
      expect(screen.getByText("Adding Rememe")).toBeInTheDocument();
    });
  });

  it("handles successful submission", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    (globalThis.fetch as jest.Mock).mockResolvedValue({
      status: 201,
      json: jest.fn().mockResolvedValue({
        contract: { address: "0xcontract" },
        nfts: [{ tokenId: "1", name: "Test NFT", raw: {} }],
      }),
    });

    const { rerender } = renderComponent();

    // First verify rememe to set up the rememe data
    await verifyAndClickAddRememe();
    expect(signMessageMock.signMessage).toHaveBeenCalled();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isSuccess: true,
      data: "signature",
    });
    rerenderComponent(rerender);

    await waitFor(() => {
      expect(screen.getByText("Status: Success")).toBeInTheDocument();
      expect(screen.getByText("Rememes Added:")).toBeInTheDocument();
      expect(screen.getByText("#1 - Test NFT")).toBeInTheDocument();
      expect(screen.getByText("Add Another")).toBeInTheDocument();
    });
    await loadLocaleMessages("de-DE");
    try {
      act(() => setLanguagePreference("de-DE"));
      const view = screen.getByRole("link", {
        name: t("de-DE", "collectionControls.rememes.viewSubmission", {
          id: "1",
        }),
      });
      expect(view).toHaveTextContent(
        t("de-DE", "artBrowse.rememes.viewAction")
      );
      expect(signMessageMock.signMessage).toHaveBeenCalledTimes(1);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("handles submission errors", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    (globalThis.fetch as jest.Mock).mockResolvedValue({
      status: 400,
      json: jest.fn().mockResolvedValue({
        error: "Invalid rememe",
        nfts: [{ tokenId: "1", raw: { error: "Token error" } }],
      }),
    });

    const { rerender } = renderComponent();

    // First verify rememe to set up the rememe data
    await verifyAndClickAddRememe();
    expect(signMessageMock.signMessage).toHaveBeenCalled();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isSuccess: true,
      data: "signature",
    });
    rerenderComponent(rerender);

    await waitFor(() => {
      expect(screen.getByText("Status: Fail")).toBeInTheDocument();
      expect(screen.getByText("Error: Invalid rememe")).toBeInTheDocument();
    });
  });

  it("stops submitting and shows the backend error when submission fails", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    (globalThis.fetch as jest.Mock).mockResolvedValue({
      status: 400,
      json: jest.fn().mockResolvedValue({
        valid: false,
        error: "Insufficient TDH",
      }),
    });

    const { rerender } = renderComponent();

    await verifyAndClickAddRememe();
    expect(signMessageMock.signMessage).toHaveBeenCalled();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isSuccess: true,
      data: "signature",
    });
    rerenderComponent(rerender);

    await waitFor(() => {
      expect(screen.getByText("Status: Fail")).toBeInTheDocument();
      expect(screen.getByText("Error: Insufficient TDH")).toBeInTheDocument();
    });

    expect(screen.queryByText("Adding Rememe")).not.toBeInTheDocument();
  });

  it("handles sign message errors", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    const { rerender } = renderComponent();
    await verifyAndClickAddRememe();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isError: true,
      error: { message: "User rejected. Something else." },
    });
    rerenderComponent(rerender);

    expect(screen.getByText("Error: User rejected")).toBeInTheDocument();
  });

  it("handles add another button click", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    (globalThis.fetch as jest.Mock).mockResolvedValue({
      status: 201,
      json: jest.fn().mockResolvedValue({
        contract: { address: "0xcontract" },
        nfts: [{ tokenId: "1", name: "Test NFT", raw: {} }],
      }),
    });

    const { rerender } = renderComponent();

    // First trigger the verification to set up the rememe
    await verifyAndClickAddRememe();
    expect(signMessageMock.signMessage).toHaveBeenCalled();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isSuccess: true,
      data: "signature",
    });
    rerenderComponent(rerender);

    // Wait for API call to complete and submission to succeed
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    await waitFor(
      () => {
        expect(screen.getByText("Add Another")).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    expect(screen.getByText("Add Another")).toBeInTheDocument();
  });

  it("fetches memes on component mount", () => {
    renderComponent();

    expect(mockFetchUrl).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/memes_lite"
    );
  });

  it("clears errors when signing new message", async () => {
    const mockSignMessage = jest.fn();
    const mockReset = jest.fn();

    mockUseSignMessage.mockReturnValue({
      ...defaultSignMessage,
      signMessage: mockSignMessage,
      reset: mockReset,
    });

    mockUseAuth.mockReturnValue({
      connectedProfile: { consolidation_key: "test-key", tdh: 10000 },
    });

    renderComponent();

    // Verify rememe and click add
    fireEvent.click(screen.getByText("Verify Rememe"));

    await waitFor(() => {
      const addButton = screen.getByText("Add Rememe");
      fireEvent.click(addButton);
    });

    expect(mockReset).toHaveBeenCalled();
  });

  it("disables the add button and shows progress while the signature is pending", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);

    const { rerender } = renderComponent();
    await verifyAndClickAddRememe();
    expect(signMessageMock.signMessage).toHaveBeenCalledTimes(1);

    mockUseSignMessage.mockReturnValue({ ...signMessageMock, isPending: true });
    rerenderComponent(rerender);

    const addButton = screen
      .getByText("Add Rememe")
      .closest("button") as HTMLButtonElement;
    expect(addButton).toBeDisabled();
    expect(addButton).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Signing Message")).toBeInTheDocument();

    fireEvent.click(addButton);
    expect(signMessageMock.signMessage).toHaveBeenCalledTimes(1);
  });

  it("blocks repeat submissions while the request is in flight and re-enables after a failure", async () => {
    mockEligibleProfile();
    const signMessageMock = {
      ...defaultSignMessage,
      signMessage: jest.fn(),
    };
    mockUseSignMessage.mockReturnValue(signMessageMock);
    const response = createDeferredPromise<unknown>();
    (globalThis.fetch as jest.Mock).mockReturnValue(response.promise);

    const { rerender } = renderComponent();
    await verifyAndClickAddRememe();

    mockUseSignMessage.mockReturnValue({
      ...signMessageMock,
      isSuccess: true,
      data: "signature",
    });
    rerenderComponent(rerender);

    await waitFor(() => {
      expect(screen.getByText("Adding Rememe")).toBeInTheDocument();
    });
    const addButton = screen
      .getByText("Add Rememe")
      .closest("button") as HTMLButtonElement;
    expect(addButton).toBeDisabled();
    expect(addButton).toHaveAttribute("aria-busy", "true");

    fireEvent.click(addButton);
    expect(signMessageMock.signMessage).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    await act(async () => {
      response.resolve({
        status: 400,
        json: jest.fn().mockResolvedValue({ error: "Insufficient TDH" }),
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Status: Fail")).toBeInTheDocument();
    });
    expect(screen.queryByText("Adding Rememe")).not.toBeInTheDocument();
    expect(addButton).toBeEnabled();
    expect(addButton).not.toHaveAttribute("aria-busy");
  });
});
