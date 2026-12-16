import { render, screen } from "@testing-library/react";

import { StreamHero } from "@/components/stream-sepolia/StreamHero";

let mockFloor = true;

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/lib/stream/instances", () => {
  const actual = jest.requireActual("@/lib/stream/instances");
  return {
    ...actual,
    getStreamInstance: () => ({ ...actual.getStreamInstance(), unclaimedPeriodFloor: mockFloor }),
  };
});
jest.mock("@/components/stream-sepolia/WalletGate", () => ({ useStreamWallet: () => ({ address: undefined }) }));
jest.mock("@/components/stream-sepolia/useStreamData", () => ({
  useMyCollections: () => ({ data: [] }),
  useWorkMeta: () => ({ data: undefined }),
}));
jest.mock("@/components/stream-sepolia/DeployContract", () => ({ artistContracts: () => ({ oneOfOne: null }) }));
jest.mock("@/components/stream-sepolia/StreamIdentity", () => ({ useStreamName: () => null }));
jest.mock("@/components/stream-sepolia/WorkArt", () => ({ WorkArt: () => null }));
jest.mock("@/components/stream-sepolia/StreamNav", () => ({ STREAM_BASE: "/stream/developers/tools", workHref: () => "#" }));

const FLOOR = /never to less than 30 days/;

describe("StreamHero, the promise about sale proceeds", () => {
  it("states the 30-day minimum where the instance's directory enforces it", () => {
    mockFloor = true;
    render(<StreamHero featured={null} now={0} />);
    expect(screen.getByText(FLOOR)).toBeInTheDocument();
  });

  it("does not state it for an older instance, whose directory has no minimum", () => {
    mockFloor = false;
    render(<StreamHero featured={null} now={0} />);
    expect(screen.queryByText(FLOOR)).not.toBeInTheDocument();
    expect(screen.getByText(/The period is 180 days at launch, a setting the network can change\./)).toBeInTheDocument();
  });
});
