import NftDelegationMoveNotice from "@/components/identity-move/NftDelegationMoveNotice";
import { NextGenMintingFor } from "@/components/nextGen/collections/collectionParts/mint/NextGenMintShared";
import {
  setIdentityFreezeAt,
  setIdentitySwitchOnAt,
} from "@/__tests__/helpers/identityFreeze";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import { DelegationCenterSection } from "@/types/enums";
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        NEXT_PUBLIC_IDENTITY_FREEZE_AT: (
          globalThis as { __identityFreezeAt?: string }
        ).__identityFreezeAt,
        NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: (
          globalThis as { __identitySwitchOnAt?: string }
        ).__identitySwitchOnAt,
      };
    },
  };
});
jest.mock("@/components/chain-identity/ChainDelegations", () => ({
  __esModule: true,
  default: () => <div data-testid="chain-delegations" />,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  ...jest.requireActual("@/lib/chain-identity/config"),
  isChainIdentityEnabled: jest.fn(() => false),
}));
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: ComponentProps<"img">) => <img {...props} alt="" />,
}));
jest.mock(
  "@/components/delegation/safe-collecting/SafeCollecting",
  () => () => <div data-testid="center" />
);
jest.mock(
  "@/components/delegation/consolidation-builder/ConsolidationBuilder",
  () => () => <div data-testid="builder" />
);
jest.mock("@/components/delegation/walletChecker/WalletChecker", () => () => (
  <div />
));
jest.mock("@/components/delegation/html/DelegationHTML", () => () => (
  <div data-testid="delegation-html" />
));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: "0xabc",
    isSafeWallet: false,
    isWalletConnectionPending: false,
    isConnected: true,
    seizeConnect: jest.fn(),
  }),
}));
jest.mock("wagmi", () => ({ useEnsName: () => ({ data: null }) }));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ asPath: "/safe-collecting" }),
  usePathname: () => "/safe-collecting",
}));

const FREEZE = Date.UTC(2026, 10, 24, 0, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

// The owner's wording, word for word.
const NOTICE =
  "From Tuesday 24 November 00:00 UTC, new delegations and consolidations on NFTDelegation don't count for 6529. Your delegations and consolidations as of that time moved to the 6529 Network. Make changes there, on this site.";
// Once changes go through the 6529 Network: what the forms still do, and
// where to go instead, on the Safe Collecting page itself and elsewhere.
const CHAIN_HEAD =
  "From Tuesday 24 November 00:00 UTC, new delegations and consolidations on NFTDelegation don't count for 6529. Your delegations and consolidations as of that time moved to the 6529 Network. The NFTDelegation forms still save to NFTDelegation on Ethereum, and NextGen mints still read it.";
const CONSOLIDATE =
  "To consolidate, add your other wallets to your identity: on your identity page, go to Wallets, then Add a wallet.";
const NOTICE_CHAIN_HERE = `${CHAIN_HEAD} To delegate for 6529, use Delegations on the 6529 Network, just below. ${CONSOLIDATE}`;
const NOTICE_CHAIN_ELSEWHERE = `${CHAIN_HEAD} To delegate for 6529, use Delegations on the 6529 Network at the top of the Safe Collecting page. ${CONSOLIDATE}`;
const IDENTITY_LINK = "Your identity on the 6529 Network";
const CHAIN_DELEGATIONS_LINK = "Delegations on the 6529 Network";

/** The 6529 Network takes changes: flows on and the switch-on passed. */
function chainActive() {
  setIdentitySwitchOnAt("2026-11-25T00:00:00Z");
  jest.mocked(isChainIdentityEnabled).mockReturnValue(true);
  jest.setSystemTime(FREEZE + DAY * 3);
}
const NEXTGEN =
  "NextGen mints still read delegations from NFTDelegation, not from the 6529 Network.";

const menuProps = {
  path: [],
  setActiveSection: jest.fn(),
  address_query: "",
  setAddressQuery: jest.fn(),
  collection_query: "",
  setCollectionQuery: jest.fn(),
  use_case_query: 0,
  setUseCaseQuery: jest.fn(),
};

const renderMintingFor = () =>
  render(
    <NextGenMintingFor
      title="Mint For"
      delegators={["0xdef"]}
      mintForAddress=""
      setMintForAddress={jest.fn()}
    />
  );

beforeEach(() => {
  jest.useFakeTimers();
  setIdentityFreezeAt("2026-11-24T00:00:00Z");
});

afterEach(() => {
  jest.useRealTimers();
  setIdentityFreezeAt(undefined);
  setIdentitySwitchOnAt(undefined);
  jest.mocked(isChainIdentityEnabled).mockReturnValue(false);
});

describe("the NFTDelegation notice", () => {
  it("renders nothing without a freeze", () => {
    setIdentityFreezeAt(undefined);
    jest.setSystemTime(FREEZE - DAY);
    const { container } = render(<NftDelegationMoveNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([FREEZE - DAY, FREEZE + 1, FREEZE + DAY * 3])(
    "gives the owner's wording at %p",
    (now) => {
      jest.setSystemTime(now);
      render(<NftDelegationMoveNotice />);
      expect(
        screen.getByRole("region", {
          name: "NFTDelegation and the 6529 Network",
        })
      ).toHaveTextContent(NOTICE);
    }
  );

  it("says what still works and where to go once the 6529 Network takes changes", () => {
    chainActive();
    render(<NftDelegationMoveNotice />);
    const notice = screen.getByRole("region", {
      name: "NFTDelegation and the 6529 Network",
    });
    expect(notice).toHaveTextContent(NOTICE_CHAIN_ELSEWHERE);
    expect(notice).not.toHaveTextContent("Make changes there, on this site.");
    expect(
      screen.getAllByRole("link").map((a) => a.getAttribute("href"))
    ).toEqual(["/safe-collecting#chain-delegations", "/network/identity"]);
    expect(
      screen.getByRole("link", { name: CHAIN_DELEGATIONS_LINK })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: IDENTITY_LINK })
    ).toBeInTheDocument();
  });

  it("keeps the earlier wording while the flows are on but before the switch-on", () => {
    setIdentitySwitchOnAt("2026-11-25T00:00:00Z");
    jest.mocked(isChainIdentityEnabled).mockReturnValue(true);
    jest.setSystemTime(FREEZE + 1);
    render(<NftDelegationMoveNotice />);
    expect(
      screen.getByRole("region", {
        name: "NFTDelegation and the 6529 Network",
      })
    ).toHaveTextContent(NOTICE);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("points just below on the Safe Collecting page, where the 6529 Network's delegations show", async () => {
    chainActive();
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(<Menu {...menuProps} section={DelegationCenterSection.CENTER} />);
    const notice = screen.getByTestId("nft-delegation-move-notice");
    expect(notice).toHaveTextContent(NOTICE_CHAIN_HERE);
    expect(await screen.findByTestId("chain-delegations")).toBeInTheDocument();
    // The panel is just below: the notice links only the identity page.
    expect(
      Array.from(notice.querySelectorAll("a")).map((a) =>
        a.getAttribute("href")
      )
    ).toEqual(["/network/identity"]);
  });

  it.each([
    DelegationCenterSection.BUILD_CONSOLIDATION,
    DelegationCenterSection.FAQ,
  ])("names the Safe Collecting page on %s", async (section) => {
    chainActive();
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(<Menu {...menuProps} section={section} />);
    expect(screen.getByTestId("nft-delegation-move-notice")).toHaveTextContent(
      NOTICE_CHAIN_ELSEWHERE
    );
    expect(screen.queryByTestId("chain-delegations")).toBeNull();
    expect(
      screen.getByRole("link", { name: CHAIN_DELEGATIONS_LINK })
    ).toHaveAttribute("href", "/safe-collecting#chain-delegations");
    expect(screen.getByRole("link", { name: IDENTITY_LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
  });

  it("keeps the earlier wording, with no link, while the flows are off", () => {
    setIdentitySwitchOnAt("2026-11-25T00:00:00Z");
    jest.setSystemTime(FREEZE + DAY * 3);
    render(<NftDelegationMoveNotice />);
    expect(
      screen.getByRole("region", {
        name: "NFTDelegation and the 6529 Network",
      })
    ).toHaveTextContent(NOTICE);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each([
    DelegationCenterSection.CENTER,
    DelegationCenterSection.BUILD_CONSOLIDATION,
    DelegationCenterSection.FAQ,
  ])("shows in the Delegation Center on %s", async (section) => {
    jest.setSystemTime(FREEZE - DAY);
    const { default: Menu } =
      await import("@/components/delegation/DelegationCenterMenu");
    render(<Menu {...menuProps} section={section} />);
    expect(screen.getByTestId("nft-delegation-move-notice")).toHaveTextContent(
      NOTICE
    );
  });
});

describe("the NextGen mint line", () => {
  it("says NextGen mints still use NFTDelegation", () => {
    jest.setSystemTime(FREEZE + DAY * 2);
    renderMintingFor();
    expect(screen.getByText(NEXTGEN)).toBeInTheDocument();
  });

  it("stays away without a freeze", () => {
    setIdentityFreezeAt(undefined);
    renderMintingFor();
    expect(screen.queryByText(NEXTGEN)).not.toBeInTheDocument();
  });
});
