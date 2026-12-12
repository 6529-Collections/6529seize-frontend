import { render, screen, waitFor } from "@testing-library/react";
import IdentityMoveNotice from "@/components/identity-move/IdentityMoveNotice";
import { useIdentityPageDecision } from "@/components/chain-identity/useIdentityPageHandle";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

// Made-up identities; they are no one's.
const NORTH = {
  handle: "northlight",
  consolidation_key: "0x5eed-0xa1c4",
} as ApiIdentity;
const QUIET = {
  handle: "quietharbor",
  consolidation_key: "0x9d41-0x47c0",
} as ApiIdentity;

let mockConnected: ApiIdentity | null = NORTH;

jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useIdentityMovePhase: () => "moved",
  useChainIdentityActive: () => true,
}));
jest.mock("@/lib/identity-move/schedule", () => ({
  ...jest.requireActual("@/lib/identity-move/schedule"),
  getIdentityFreezeAtMs: () => Date.UTC(2026, 10, 29),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ connectedProfile: mockConnected }),
}));
jest.mock("@/components/chain-identity/useIdentityPageHandle", () => ({
  useIdentityPageDecision: jest.fn(),
}));

const decision = jest.mocked(useIdentityPageDecision);
const LINK = "Your identity on the 6529 Network";

const notice = () => screen.getByTestId("identity-move-notice");

beforeEach(() => {
  mockConnected = NORTH;
  decision.mockReset();
});

describe("IdentityMoveNotice's link to /network/identity on an identity page", () => {
  it("leaves the link out on your own page while /network/identity would open it again, and says your changes are here", async () => {
    decision.mockReturnValue("northlight");
    render(<IdentityMoveNotice profile={NORTH} />);
    await waitFor(() =>
      expect(notice()).toHaveTextContent(
        "Identities, handles, ratings, consolidations and delegations are on the 6529 Network. Change yours here, on your identity's tabs."
      )
    );
    expect(notice()).not.toHaveTextContent("Change yours there");
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
  });

  it("leaves the link out on your own page while that is still decided", async () => {
    decision.mockReturnValue(undefined);
    render(<IdentityMoveNotice profile={NORTH} />);
    await waitFor(() => expect(decision).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
  });

  it("links on your own page once /network/identity stays: your identity isn't on the chain", async () => {
    decision.mockReturnValue(null);
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    expect(notice()).toHaveTextContent(
      "Change yours there, through this site."
    );
  });

  it("links on someone else's page, to yours, and decides nothing there", async () => {
    mockConnected = QUIET;
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    expect(decision).not.toHaveBeenCalled();
  });

  it("links signed out", async () => {
    mockConnected = null;
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    expect(decision).not.toHaveBeenCalled();
  });

  it("links as before away from an identity page", () => {
    render(<IdentityMoveNotice />);
    expect(screen.getByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
  });
});
