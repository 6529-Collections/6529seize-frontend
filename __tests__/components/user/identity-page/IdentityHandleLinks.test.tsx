import { act, fireEvent, render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useChainIdentityData } from "@/components/chain-identity/useChainIdentityData";
import IdentityHandleLinks from "@/components/user/identity-page/IdentityHandleLinks";
import IdentityHandleLinksLazy from "@/components/user/identity-page/IdentityHandleLinksLazy";
import {
  HANDLE_SECTION,
  closeOwnSections,
  useOwnSections,
} from "@/components/user/identity-page/ownSections";
import {
  useChainIdentityOf,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_VALIDATORS,
  apiIdentity,
  chainData,
  chainIdentity,
  north,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({ address: undefined })),
}));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => true,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  ...jest.requireActual("@/lib/chain-identity/config"),
  isChainIdentityEnabled: () => true,
}));
let mockUser: string | undefined = "northlight";
jest.mock("next/navigation", () => ({
  useParams: () => (mockUser === undefined ? null : { user: mockUser }),
}));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: () => true,
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
}));
jest.mock("@/components/chain-identity/useChainIdentityData", () => ({
  useChainIdentityData: jest.fn(),
}));
// Where Release your handle goes: null until its screen exists.
let mockReleaseHref: string | null = null;
jest.mock("@/components/user/identity-page/handleLinks", () => ({
  get HANDLE_RELEASE_HREF() {
    return mockReleaseHref;
  },
}));

const auth = jest.mocked(useAuth);

function OpenSections() {
  const open = useOwnSections();
  return <output data-testid="open">{[...open].join(" ")}</output>;
}

function signedIn(who: "northlight" | "quietharbor" | null) {
  auth.mockReturnValue({
    connectedProfile: who ? apiIdentity(who) : null,
  } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  closeOwnSections();
  mockUser = "northlight";
  mockReleaseHref = null;
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  jest
    .mocked(useChainIdentityData)
    .mockReturnValue(chainData(chainIdentity("northlight")) as never);
  jest
    .mocked(useSeizeConnectContext)
    .mockReturnValue({ address: north.primary } as never);
  signedIn("northlight");
});

describe("IdentityHandleLinks under the name", () => {
  it.each([true, false])(
    "opens the handle form on the Identity tab (compact %s)",
    (compact) => {
      render(
        <>
          <IdentityHandleLinks
            profile={apiIdentity("northlight")}
            compact={compact}
          />
          <OpenSections />
        </>
      );
      const link = screen.getByRole("link", { name: "Change your handle" });
      expect(link).toHaveAttribute("href", "/northlight#chain-identity-handle");
      expect(link.textContent).toBe(compact ? "" : "Change your handle");
      fireEvent.click(link);
      expect(screen.getByTestId("open")).toHaveTextContent(HANDLE_SECTION);
    }
  );

  it("keeps the address the page was opened at", () => {
    mockUser = "0xABC";
    render(<IdentityHandleLinks profile={apiIdentity("northlight")} />);
    expect(
      screen.getByRole("link", { name: "Change your handle" })
    ).toHaveAttribute("href", "/0xabc#chain-identity-handle");
  });

  it.each([true, false])(
    "shows the Claim a handle link when there is no handle (compact %s)",
    (compact) => {
      jest
        .mocked(useChainIdentityData)
        .mockReturnValue(
          chainData({ ...chainIdentity("northlight"), handle: null }) as never
        );
      render(
        <IdentityHandleLinks
          profile={apiIdentity("northlight")}
          compact={compact}
        />
      );
      expect(
        screen.getByRole("link", { name: "Claim a handle" })
      ).toHaveTextContent("Claim a handle");
      expect(screen.queryByText("Release your handle")).not.toBeInTheDocument();
    }
  );

  it("shows no Release your handle while its screen doesn't exist", () => {
    render(<IdentityHandleLinks profile={apiIdentity("northlight")} />);
    expect(screen.queryByText("Release your handle")).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "keeps Release your handle reachable when available (compact %s)",
    (compact) => {
      mockReleaseHref = "/release-screen";
      render(
        <IdentityHandleLinks
          profile={apiIdentity("northlight")}
          compact={compact}
        />
      );
      expect(
        screen.getByRole("link", { name: "Release your handle" })
      ).toHaveAttribute("href", "/release-screen");
      expect(
        screen.getByRole("link", { name: "Change your handle" })
      ).toBeInTheDocument();
    }
  );

  it("loads on your own identity, after hydration", async () => {
    render(<IdentityHandleLinksLazy profile={apiIdentity("northlight")} />);
    expect(
      await screen.findByRole("link", { name: "Change your handle" })
    ).toBeInTheDocument();
  });

  it("loads nothing and reads nothing on someone else's identity", async () => {
    signedIn("quietharbor");
    const { container } = render(
      <IdentityHandleLinksLazy profile={apiIdentity("northlight")} />
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container).toBeEmptyDOMElement();
    expect(useChainIdentityData).not.toHaveBeenCalled();
  });

  it("shows nothing signed out", () => {
    signedIn(null);
    const { container } = render(
      <IdentityHandleLinks profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing signed in with a wallet outside the identity on the chain", () => {
    jest.mocked(useSeizeConnectContext).mockReturnValue({
      address: "0xe7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7",
    } as never);
    const { container } = render(
      <IdentityHandleLinks profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
