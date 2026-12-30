import DropForgeLaunchClaimPageClient from "@/components/drop-forge/launch/DropForgeLaunchClaimPageClient";
import { getClaim } from "@/services/api/memes-minting-claims-api";
import { render, screen } from "@testing-library/react";

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({}),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({}),
}));
jest.mock("@/components/auth/useConnectedAction", () => ({
  getConnectedActionFingerprint: () => "claim",
  useConnectedAction: () => jest.fn(),
}));
jest.mock("@/hooks/useDropForgePermissions", () => ({
  useDropForgePermissions: () => ({
    hasWallet: true,
    canAccessLaunchPage: true,
    canManageClaimActions: false,
  }),
}));
jest.mock("@/hooks/useDropForgeManifoldClaim", () => ({
  useDropForgeManifoldClaim: () => ({ claim: null }),
}));
jest.mock("@/hooks/useDropForgeSettings", () => ({
  useDropForgeSettings: () => ({}),
}));
jest.mock("@/hooks/useDropForgeLaunch", () => ({
  useDropForgeLaunch: () => ({}),
}));
jest.mock("@/hooks/useDropForgeManualWrite", () => ({
  useDropForgeManualWrite: () => ({}),
}));
jest.mock("@/services/api/memes-minting-claims-api", () => ({
  getClaim: jest.fn(),
  getMemesMintingRoots: jest.fn().mockResolvedValue([]),
  getDistributionAirdropsArtist: jest.fn().mockResolvedValue([]),
  getDistributionAirdropsTeam: jest.fn().mockResolvedValue([]),
  getFinalSubscriptionsByPhase: jest.fn().mockResolvedValue([]),
}));

function renderExistingClaim(claimId: number) {
  jest.mocked(getClaim).mockResolvedValue({
    claim_id: claimId,
    contract: "0x0000000000000000000000000000000000000529",
    drop_id: `drop-${claimId}`,
    name: `Claim ${claimId}`,
    description: "Launch claim for schedule checks",
    attributes: [],
  });
  render(<DropForgeLaunchClaimPageClient claimId={claimId} />);
}

it("keeps an existing out-of-range claim usable without a schedule", async () => {
  renderExistingClaim(100_001);

  expect(await screen.findByText("Mint schedule unavailable")).toBeVisible();
  expect(screen.getByRole("button", { name: "Details" })).toBeVisible();
});

it.each([564, 100_000])("shows the schedule for claim %i", async (claimId) => {
  renderExistingClaim(claimId);

  expect(await screen.findByText(/^Scheduled for /)).toBeVisible();
  expect(screen.queryByText("Mint schedule unavailable")).toBeNull();
});

it("omits the schedule row for claim zero", async () => {
  renderExistingClaim(0);

  expect(await screen.findByRole("button", { name: "Details" })).toBeVisible();
  expect(screen.queryByText(/^Scheduled for /)).toBeNull();
  expect(screen.queryByText("Mint schedule unavailable")).toBeNull();
});

it("shows the claim error for a missing out-of-range claim", async () => {
  jest.mocked(getClaim).mockRejectedValue(new Error("Claim not found"));
  render(<DropForgeLaunchClaimPageClient claimId={100_001} />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Claim not found");
  expect(screen.queryByText("Mint schedule unavailable")).toBeNull();
});
