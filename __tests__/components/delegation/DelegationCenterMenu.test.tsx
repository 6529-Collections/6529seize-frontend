import { MEMES_CONTRACT } from "@/constants/constants";
import type { DelegationToastState } from "@/components/delegation/DelegationToast";
import { DelegationCenterSection } from "@/types/enums";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { t } from "@/i18n/messages";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type ComponentProps, type ReactNode } from "react";

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: ComponentProps<"img">) => <img {...props} />,
}));

jest.mock(
  "@/components/delegation/safe-collecting/SafeCollecting",
  () => () => <div data-testid="center" />
);
jest.mock("@/components/delegation/walletChecker/WalletChecker", () => () => (
  <div />
));
jest.mock("@/components/delegation/NewDelegation", () => {
  return function MockNewDelegation() {
    const [value, setValue] = jest.requireActual("react").useState("");
    return (
      <input
        aria-label="Mock delegation address"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    );
  };
});
jest.mock("@/components/delegation/NewSubDelegation", () => () => <div />);
jest.mock("@/components/delegation/NewConsolidation", () => {
  return function MockConsolidation({
    onSetToast,
  }: {
    readonly onSetToast: (toast: DelegationToastState) => void;
  }) {
    return (
      <>
        {(["confirm_wallet", "submitted"] as const).map((status) => (
          <button
            type="button"
            key={status}
            onClick={() =>
              onSetToast({ status, title: "Register Consolidation" })
            }
          >
            {status}
          </button>
        ))}
      </>
    );
  };
});
jest.mock("@/components/delegation/NewAssignPrimaryAddress", () => () => (
  <div />
));
jest.mock("@/components/delegation/CollectionDelegation", () => () => <div />);
const mockBuilderProps = jest.fn();
jest.mock(
  "@/components/delegation/consolidation-builder/ConsolidationBuilder",
  () => {
    return function MockConsolidationBuilder(props: {
      connectedAddress: string | undefined;
      walletResolving: boolean;
    }) {
      mockBuilderProps(props);
      const [value, setValue] = jest.requireActual("react").useState("");
      return (
        <input
          aria-label="Mock builder wallet"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      );
    };
  }
);
jest.mock(
  "@/components/delegation/html/DelegationHTML",
  () =>
    ({ faqArticleNotice }: { faqArticleNotice?: ReactNode }) => (
      <div data-testid="delegation-html">{faqArticleNotice}</div>
    )
);
let mockShowMoveNotice = false;
jest.mock(
  "@/components/identity-move/NftDelegationMoveNotice",
  () => () => (mockShowMoveNotice ? <div data-testid="move-notice" /> : null)
);
jest.mock("@/components/delegation/tap-guide/TapGuide", () => () => (
  <div data-testid="tap-guide" />
));

let mockConnectedAddress = "0xabc";
let mockWalletPending = false;
let mockIsSafeWallet = false;
let mockIsConnected = true;
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: mockConnectedAddress,
    isSafeWallet: mockIsSafeWallet,
    isWalletConnectionPending: mockWalletPending,
    isConnected: mockIsConnected,
    seizeConnect: jest.fn(),
  }),
}));

jest.mock("wagmi", () => ({ useEnsName: () => ({ data: "ens" }) }));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ asPath: "/delegation" }),
  usePathname: () => "/delegation",
}));

jest.mock(
  "@/components/chain-identity/ChainDelegations",
  () =>
    function MockDelegations({
      memesAirdrop,
    }: {
      readonly memesAirdrop: boolean;
    }) {
      return (
        <span>{memesAirdrop ? "Memes airdrop form" : "General form"}</span>
      );
    }
);
let mockNetwork = false;
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  ...jest.requireActual("@/hooks/useIdentityMovePhase"),
  useChainIdentityActive: () => mockNetwork,
}));

const props = {
  section: DelegationCenterSection.CENTER,
  path: [],
  setActiveSection: jest.fn(),
  address_query: "",
  setAddressQuery: jest.fn(),
  collection_query: "",
  setCollectionQuery: jest.fn(),
  use_case_query: 0,
  setUseCaseQuery: jest.fn(),
};

describe("DelegationCenterMenu links", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConnectedAddress = "0xabc";
    mockWalletPending = false;
    mockIsSafeWallet = false;
    mockIsConnected = true;
    mockShowMoveNotice = false;
  });

  it("switches menu and disconnected wallet instructions in place", async () => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    mockIsConnected = false;
    const { rerender } = render(<Menu {...props} />);
    try {
      act(() => setLanguagePreference("fr-FR"));
      const nav = screen.getByRole("navigation", {
        name: t("fr-FR", "safeCollecting.menuLabel"),
      });
      fireEvent.click(
        within(nav).getByRole("button", {
          name: t("fr-FR", "profileDisplay.headingWalletChecker"),
        })
      );
      expect(props.setActiveSection).toHaveBeenCalledWith(
        DelegationCenterSection.CHECKER
      );
      rerender(
        <Menu
          {...props}
          section={DelegationCenterSection.REGISTER_DELEGATION}
        />
      );
      expect(
        screen.getByRole("heading", {
          name: t("fr-FR", "delegationForms.connect.delegation.title"),
        })
      ).toBeInTheDocument();
      expect(
        screen.getByText(t("fr-FR", "delegationForms.connect.delegation.body"))
      ).toBeInTheDocument();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("shows the NFTDelegation notice under a FAQ article's header, not above the menu", async () => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    mockShowMoveNotice = true;
    render(
      <Menu
        {...props}
        section={DelegationCenterSection.HTML}
        path={["faq", "register-delegation"]}
      />
    );
    const notice = screen.getByTestId("move-notice");
    expect(screen.getAllByTestId("move-notice")).toHaveLength(1);
    expect(screen.getByTestId("delegation-html")).toContainElement(notice);
  });

  it.each([
    ["the Delegation Center", DelegationCenterSection.CENTER, []],
    ["the FAQ index", DelegationCenterSection.FAQ, []],
    [
      "a top-level article",
      DelegationCenterSection.HTML,
      ["consolidation-use-cases"],
    ],
  ])(
    "keeps the NFTDelegation notice at the top of %s",
    async (_name, section, path) => {
      const { default: Menu } =
        await import("@/components/delegation/DelegationCenterMenu");
      mockShowMoveNotice = true;
      render(<Menu {...props} section={section} path={path} />);
      expect(screen.getAllByTestId("move-notice")).toHaveLength(1);
      const html = screen.queryByTestId("delegation-html");
      if (html)
        expect(html).not.toContainElement(screen.getByTestId("move-notice"));
    }
  );

  it.each([
    DelegationCenterSection.REGISTER_DELEGATION,
    DelegationCenterSection.REGISTER_SUB_DELEGATION,
    DelegationCenterSection.REGISTER_CONSOLIDATION,
    DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
  ])(
    "offers a return link without a live signing connection on %s",
    async (section) => {
      const { default: Menu } =
        await import("@/components/delegation/DelegationCenterMenu");
      // A remembered identity/address does not supply a wallet signing connection.
      mockIsConnected = false;
      render(<Menu {...props} section={section} />);
      expect(
        screen.getByRole("button", { name: "Connect Wallet" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Back to Safe Collecting" })
      ).toHaveAttribute("href", "/safe-collecting");
      expect(
        screen.queryByLabelText("Mock delegation address")
      ).not.toBeInTheDocument();
    }
  );

  it("renders resource links", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    render(<DelegationCenterMenu {...props} />);
    const etherscan = screen
      .getAllByText("Etherscan")[0]
      ?.closest("a") as HTMLAnchorElement;
    expect(etherscan?.href).toContain("etherscan.io/address");
    const github = screen.getAllByText("GitHub")[0]?.closest("a");
    expect(github).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections/nftdelegation"
    );
  });

  it("changes section on wallet checker click", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    render(<DelegationCenterMenu {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Wallet Checker" }));
    expect(props.setActiveSection).toHaveBeenCalledWith(
      DelegationCenterSection.CHECKER
    );
  });

  it("opens the TAP guide from its tab", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    render(<DelegationCenterMenu {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "TAP Guide" }));
    expect(props.setActiveSection).toHaveBeenCalledWith(
      DelegationCenterSection.WALLET_ARCHITECTURE
    );
    expect(
      screen.queryByRole("button", { name: "Wallet Architecture" })
    ).not.toBeInTheDocument();
  });

  it("renders the native TAP guide instead of the legacy article", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    render(
      <DelegationCenterMenu
        {...props}
        section={DelegationCenterSection.WALLET_ARCHITECTURE}
      />
    );
    expect(screen.getByTestId("tap-guide")).toBeInTheDocument();
    expect(screen.queryByTestId("delegation-html")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "TAP Guide" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it.each([
    DelegationCenterSection.REGISTER_DELEGATION,
    DelegationCenterSection.REGISTER_SUB_DELEGATION,
    DelegationCenterSection.REGISTER_CONSOLIDATION,
    DelegationCenterSection.BUILD_CONSOLIDATION,
    DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
  ])("hides navigation on focused action route %s", async (section) => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;

    render(<DelegationCenterMenu {...props} section={section} />);

    expect(
      screen.queryByRole("navigation", { name: "Safe collecting" })
    ).not.toBeInTheDocument();
  });

  it("resets standalone form state when the connected account changes", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    const actionProps = {
      ...props,
      section: DelegationCenterSection.REGISTER_DELEGATION,
    };
    const { rerender } = render(<DelegationCenterMenu {...actionProps} />);
    const addressInput = screen.getByRole("textbox", {
      name: "Mock delegation address",
    });

    fireEvent.change(addressInput, { target: { value: "0xrecipient" } });
    expect(addressInput).toHaveValue("0xrecipient");

    mockConnectedAddress = "0xdef";
    rerender(<DelegationCenterMenu {...actionProps} />);

    expect(
      screen.getByRole("textbox", { name: "Mock delegation address" })
    ).toHaveValue("");
  });

  it.each([
    ["submitted", "switch"],
    ["confirm_wallet", "disconnect"],
    ["submitted", "restore"],
  ] as const)(
    "retires a %s dialog when the wallet begins a %s",
    async (status, transition) => {
      const { default: Menu } =
        await import("@/components/delegation/DelegationCenterMenu");
      const form = () => (
        <Menu
          {...props}
          section={DelegationCenterSection.REGISTER_CONSOLIDATION}
        />
      );
      const { rerender } = render(form());
      fireEvent.click(screen.getByRole("button", { name: status }));
      const dialog = screen.getByRole("dialog", {
        name: "Register Consolidation",
      });
      mockConnectedAddress = "0xABC";
      rerender(form());
      expect(dialog).toBeInTheDocument();

      if (transition === "switch") mockConnectedAddress = "0xdef";
      if (transition === "disconnect") mockIsConnected = false;
      if (transition === "restore") mockWalletPending = true;
      rerender(form());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      mockConnectedAddress = "0xabc";
      mockIsConnected = true;
      mockWalletPending = false;
      rerender(form());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "confirm_wallet" }));
      expect(
        screen.getByRole("dialog", { name: "Register Consolidation" })
      ).toBeInTheDocument();
    }
  );

  it("keeps the guided consolidation flow mounted while signers switch wallets", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    const builderProps = {
      ...props,
      section: DelegationCenterSection.BUILD_CONSOLIDATION,
    };
    const { rerender } = render(<DelegationCenterMenu {...builderProps} />);
    const input = screen.getByRole("textbox", { name: "Mock builder wallet" });
    fireEvent.change(input, { target: { value: "0xplanned" } });
    expect(mockBuilderProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        connectedAddress: "0xabc",
        isSafeWallet: false,
        walletResolving: false,
      })
    );

    mockConnectedAddress = "0xdef";
    mockWalletPending = true;
    mockIsSafeWallet = true;
    rerender(<DelegationCenterMenu {...builderProps} />);

    expect(
      screen.getByRole("textbox", { name: "Mock builder wallet" })
    ).toHaveValue("0xplanned");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(mockBuilderProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        connectedAddress: "0xdef",
        isSafeWallet: true,
        walletResolving: true,
      })
    );
  });

  it("clears a primary-address query when the connected account changes", async () => {
    const mod = await import("@/components/delegation/DelegationCenterMenu");
    const DelegationCenterMenu = mod.default;
    const setAddressQuery = jest.fn();
    const actionProps = {
      ...props,
      section: DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
      address_query: "0xrecipient",
      setAddressQuery,
    };
    const { rerender } = render(<DelegationCenterMenu {...actionProps} />);

    mockConnectedAddress = "0xdef";
    rerender(<DelegationCenterMenu {...actionProps} />);

    expect(setAddressQuery).toHaveBeenCalledWith("");
  });

  it("renders toast text without interpreting it as html", async () => {
    const mod = await import("@/components/delegation/DelegationToast");
    const { DelegationToast } = mod;

    render(
      <DelegationToast
        toast={{
          status: "error",
          title: "Wallet Error",
          message: '<img src="x" onerror="alert(1)" />',
        }}
        showToast={true}
        setShowToast={jest.fn()}
      />
    );

    expect(
      screen.getByDisplayValue('<img src="x" onerror="alert(1)" />')
    ).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it("portals delegation notifications into a viewport-fixed dialog", async () => {
    const mod = await import("@/components/delegation/DelegationToast");
    const { DelegationToast } = mod;

    render(
      <div style={{ transform: "translateZ(0)" }}>
        <DelegationToast
          toast={{
            status: "success",
            title: "Viewport Notice",
            message: "Visible without scrolling",
            transactionHash: "0xabc",
          }}
          showToast={true}
          setShowToast={jest.fn()}
        />
      </div>
    );

    const dialog = screen.getByRole("dialog", { name: "Viewport Notice" });
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(dialog.parentElement).toHaveClass("tw-fixed", "tw-inset-0");
    expect(screen.getByRole("link", { name: "View Tx" })).toHaveAttribute(
      "href",
      expect.stringContaining("etherscan.io/tx/0xabc")
    );
  });

  it("reopens shared delegation toasts after a dismiss", async () => {
    const mod = await import("@/components/delegation/DelegationToast");
    const { DelegationToast, useDelegationToast } = mod;

    function ToastHarness() {
      const toastState = useDelegationToast();

      return (
        <div>
          <button
            type="button"
            onClick={() =>
              toastState.showDelegationToast({
                status: "success",
                title: "First Toast",
                message: "First body",
              })
            }
          >
            Show first
          </button>
          <button
            type="button"
            onClick={() => toastState.setToastVisibility(false)}
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={() =>
              toastState.showDelegationToast({
                status: "success",
                title: "Second Toast",
                message: "Second body",
              })
            }
          >
            Show second
          </button>
          {toastState.toast && (
            <DelegationToast
              toast={toastState.toast}
              showToast={toastState.showToast}
              setShowToast={toastState.setToastVisibility}
            />
          )}
        </div>
      );
    }

    render(<ToastHarness />);

    fireEvent.click(screen.getByText("Show first"));
    expect(screen.getByText("First Toast")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Dismiss"));
    expect(screen.queryByText("First Toast")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Show second"));
    expect(screen.getByText("Second Toast")).toBeInTheDocument();
  });
});

it.each([
  DelegationCenterSection.REGISTER_DELEGATION,
  DelegationCenterSection.REGISTER_SUB_DELEGATION,
  DelegationCenterSection.REGISTER_CONSOLIDATION,
  DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
])("waits for the live connector on %s", async (section) => {
  const { default: Menu } =
    await import("@/components/delegation/DelegationCenterMenu");
  mockWalletPending = true;
  mockConnectedAddress = "";
  const { rerender } = render(<Menu {...props} section={section} />);
  expect(screen.getByRole("status")).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Back to Safe Collecting" })
  ).toHaveAttribute("href", "/safe-collecting");
  expect(
    screen.queryByRole("button", { name: "Connect Wallet" })
  ).not.toBeInTheDocument();
  mockWalletPending = false;
  rerender(<Menu {...props} section={section} />);
  expect(
    screen.getByRole("button", { name: "Connect Wallet" })
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Back to Safe Collecting" })
  ).toHaveAttribute("href", "/safe-collecting");
});

describe("DelegationCenterMenu on the 6529 Network", () => {
  beforeEach(() => {
    mockConnectedAddress = "0xabc";
    mockIsConnected = true;
    mockNetwork = true;
  });

  it("opens the requested airdrop form and clears the preset on a general link", async () => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    const { rerender } = render(
      <Menu {...props} collection_query={MEMES_CONTRACT} use_case_query={3} />
    );
    expect(await screen.findByText("Memes airdrop form")).toBeInTheDocument();
    rerender(<Menu {...props} />);
    expect(await screen.findByText("General form")).toBeInTheDocument();
  });
  afterEach(() => {
    mockNetwork = false;
    mockShowMoveNotice = false;
  });

  it.each([
    DelegationCenterSection.REGISTER_DELEGATION,
    DelegationCenterSection.REGISTER_SUB_DELEGATION,
    DelegationCenterSection.REGISTER_CONSOLIDATION,
    DelegationCenterSection.BUILD_CONSOLIDATION,
    DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
    DelegationCenterSection.ANY_COLLECTION,
    DelegationCenterSection.MEMES_COLLECTION,
    DelegationCenterSection.MEME_LAB_COLLECTION,
    DelegationCenterSection.GRADIENTS_COLLECTION,
  ])("labels %s as an NFTDelegation contract tool", async (section) => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(<Menu {...props} section={section} />);
    const note = screen.getByRole("region", {
      name: "NFTDelegation contract tools",
    });
    expect(note).toHaveTextContent(
      "These tools register on the NFTDelegation contract. That no longer counts for 6529"
    );
    expect(
      within(note).getByRole("link", {
        name: "Your identity on the 6529 Network",
      })
    ).toHaveAttribute("href", "/network/identity");
  });

  it("says the Wallet Checker shows NFTDelegation records", async () => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(<Menu {...props} section={DelegationCenterSection.CHECKER} />);
    expect(
      screen.getByRole("region", { name: "NFTDelegation contract tools" })
    ).toHaveTextContent(
      "The Wallet Checker shows records on the NFTDelegation contract."
    );
  });

  it("keeps a FAQ article's notice under its header without the contract-tools box", async () => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    mockShowMoveNotice = true;
    render(
      <Menu
        {...props}
        section={DelegationCenterSection.HTML}
        path={["faq", "register-delegation"]}
      />
    );
    expect(screen.getAllByTestId("move-notice")).toHaveLength(1);
    expect(screen.getByTestId("delegation-html")).toContainElement(
      screen.getByTestId("move-notice")
    );
    expect(
      screen.queryByRole("region", { name: "NFTDelegation contract tools" })
    ).toBeNull();
  });

  it("leaves guide pages unlabelled", async () => {
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(<Menu {...props} section={DelegationCenterSection.FAQ} />);
    expect(
      screen.queryByRole("region", { name: "NFTDelegation contract tools" })
    ).toBeNull();
  });

  it("adds no label without the chain flows", async () => {
    mockNetwork = false;
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(
      <Menu {...props} section={DelegationCenterSection.REGISTER_DELEGATION} />
    );
    expect(
      screen.queryByRole("region", { name: "NFTDelegation contract tools" })
    ).toBeNull();
  });
});
