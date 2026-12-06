import NftDelegationMoveNotice from "@/components/identity-move/NftDelegationMoveNotice";
import { NextGenMintingFor } from "@/components/nextGen/collections/collectionParts/mint/NextGenMintShared";
import { setIdentityFreezeAt } from "@/__tests__/helpers/identityFreeze";
import { DelegationCenterSection } from "@/types/enums";
import { render, renderHook, screen } from "@testing-library/react";
import { useNftDelegationMoveDate } from "@/components/identity-move/useNftDelegationMoveDate";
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
      };
    },
  };
});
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
let mockChainIdentityEnabled = false;
jest.mock("@/lib/chain-identity/config", () => ({
  ...jest.requireActual("@/lib/chain-identity/config"),
  isChainIdentityEnabled: () => mockChainIdentityEnabled,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ asPath: "/safe-collecting" }),
  usePathname: () => "/safe-collecting",
}));

const FREEZE = Date.UTC(2026, 10, 24, 0, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

// The owner's wording, word for word.
const NOTICE =
  "From Tuesday 24 November 00:00 UTC, new delegations and consolidations on NFTDelegation don't count for 6529. Your delegations and consolidations as of that time moved to the 6529 Network. Make changes there, on this site.";
// After the switch-on.
const MOVED =
  "6529 has moved off NFTDelegation. Your identity, consolidations and delegations are now on the 6529 Network. What you had registered on NFTDelegation by the freeze on Tuesday 24 November was copied over, so nothing was lost. Registrations made on NFTDelegation since the freeze don't count for 6529.";
const CONTRACT =
  "NFTDelegation itself is not going away. It is a permanent, open-source contract on Ethereum, and anyone can keep using it for their own projects. NextGen mints still read it for now.";
const ARRIVED =
  "You followed a link to nftdelegation.com. 6529's delegation tools now live here.";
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
  mockChainIdentityEnabled = false;
});

describe("the NFTDelegation notice", () => {
  it("renders nothing without a freeze", () => {
    setIdentityFreezeAt(undefined);
    jest.setSystemTime(FREEZE - DAY);
    const { container } = render(<NftDelegationMoveNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([FREEZE - DAY, FREEZE + 1])(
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

describe("the NFTDelegation notice after the switch-on", () => {
  it("says 6529 moved off NFTDelegation and the contract stays open", () => {
    jest.setSystemTime(FREEZE + DAY * 3);
    render(<NftDelegationMoveNotice />);
    const notice = screen.getByRole("region", {
      name: "NFTDelegation and the 6529 Network",
    });
    expect(notice).toHaveTextContent(MOVED);
    expect(notice).toHaveTextContent(CONTRACT);
    expect(notice).not.toHaveTextContent(ARRIVED);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("greets visitors redirected from nftdelegation.com", () => {
    jest.setSystemTime(FREEZE + DAY * 3);
    render(<NftDelegationMoveNotice fromNftDelegation />);
    const paragraphs = Array.from(
      screen.getByTestId("nft-delegation-move-notice").querySelectorAll("p")
    ).map((p) => p.textContent);
    expect(paragraphs).toEqual([ARRIVED, MOVED, CONTRACT]);
  });

  it("keeps the freeze wording for redirected visitors before the switch-on", () => {
    jest.setSystemTime(FREEZE - DAY);
    render(<NftDelegationMoveNotice fromNftDelegation />);
    const notice = screen.getByTestId("nft-delegation-move-notice");
    expect(notice).toHaveTextContent(NOTICE);
    expect(notice).not.toHaveTextContent(ARRIVED);
  });

  it("links to the identity on the 6529 Network when the chain flows are on", () => {
    mockChainIdentityEnabled = true;
    jest.setSystemTime(FREEZE + DAY * 3);
    render(<NftDelegationMoveNotice />);
    expect(
      screen.getByRole("link", { name: "Your identity on the 6529 Network" })
    ).toHaveAttribute("href", "/network/identity");
  });
});

describe("useNftDelegationMoveDate", () => {
  it("is null before the switch-on and without a freeze", () => {
    jest.setSystemTime(FREEZE + 1);
    expect(
      renderHook(() => useNftDelegationMoveDate("en-US")).result.current
    ).toBeNull();
    setIdentityFreezeAt(undefined);
    jest.setSystemTime(FREEZE + DAY * 3);
    expect(
      renderHook(() => useNftDelegationMoveDate("en-US")).result.current
    ).toBeNull();
  });

  it.each([
    ["en-US", "November 24, 2026"],
    ["en-GB", "24 November 2026"],
    ["de-DE", "24. November 2026"],
  ] as const)(
    "formats the freeze day for %s after the switch-on",
    (locale, expected) => {
      jest.setSystemTime(FREEZE + DAY * 3);
      expect(
        renderHook(() => useNftDelegationMoveDate(locale)).result.current
      ).toBe(expected);
    }
  );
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
