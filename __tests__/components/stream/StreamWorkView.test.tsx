import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import { StreamWorkView } from "@/components/stream/StreamWorkView";
import { StreamApiError } from "@/components/stream/useStreamApi";
import { allStreamInstances, switchStreamInstance } from "@/lib/stream/instances";

let mockWork: { data?: unknown; isPending: boolean; error: Error | null; refetch: jest.Mock };

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/components/stream/useStreamApi", () => ({
  ...jest.requireActual("@/components/stream/useStreamApi"),
  useStreamWork: () => mockWork,
}));
jest.mock("@/lib/stream/instances", () => ({
  ...jest.requireActual("@/lib/stream/instances"),
  switchStreamInstance: jest.fn(),
}));
// These cases never load a work, so its panels stay out of the test.
jest.mock("@/components/stream-sepolia/EditionPanel", () => ({ EditionPanel: () => null }));
jest.mock("@/components/stream-sepolia/OneOfOnePanel", () => ({ CARD: "card", LABEL: "label", OneOfOnePanel: () => null }));
jest.mock("@/components/stream-sepolia/StreamIdentity", () => ({ StreamArtist: () => null, StreamIdentity: () => null }));
jest.mock("@/components/stream-sepolia/StreamLoading", () => ({ StreamLoading: () => null }));
jest.mock("@/components/stream-sepolia/WorkFacts", () => ({ WorkFacts: () => null }));
jest.mock("@/components/stream-sepolia/useStreamData", () => ({
  ServerChainClockProvider: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
  useNow: () => 0,
}));
jest.mock("@/components/stream/StreamArt", () => ({ StreamArt: () => null }));

const r12 = allStreamInstances().find((instance) => instance.name === "r12");
if (!r12) throw new Error("no r12 instance");
const R12_STREAM = r12.addresses.stream;
const R12_EDITIONS = r12.addresses.streamEditions;
const UNKNOWN = "0x000000000000000000000000000000000000dEaD";
const OLDER_LINE = /This work was made on r12, an earlier Sepolia test instance/;

function failWith(status: number): void {
  mockWork = { isPending: false, error: new StreamApiError(status), refetch: jest.fn() };
}

describe("StreamWorkView, when the work cannot be shown", () => {
  beforeAll(() => {
    window.scrollTo = jest.fn();
  });
  beforeEach(() => {
    jest.mocked(switchStreamInstance).mockClear();
  });

  it("names the older instance of a 6529 Stream work and opens it on the developer pages", () => {
    failWith(404);
    render(<StreamWorkView token={R12_STREAM} tokenId="2" />);
    expect(screen.getByText(OLDER_LINE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See it on r12" }));
    expect(switchStreamInstance).toHaveBeenCalledWith("r12", `/stream/developers/tools/work/${R12_STREAM}/2`);
  });

  it("does the same for a token of the older instance's editions contract", () => {
    failWith(404);
    render(<StreamWorkView token={R12_EDITIONS} tokenId="2" />);
    expect(screen.getByText(OLDER_LINE)).toBeInTheDocument();
  });

  it("says a work on an unknown contract is not on 6529 Stream", () => {
    failWith(404);
    render(<StreamWorkView token={UNKNOWN} tokenId="2" />);
    expect(screen.getByText("This work is not on 6529 Stream.")).toBeInTheDocument();
    expect(screen.queryByText(OLDER_LINE)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /See it on/ })).not.toBeInTheDocument();
  });

  it("keeps the retry message when the read failed for another reason, also for an older token", () => {
    failWith(503);
    render(<StreamWorkView token={R12_STREAM} tokenId="2" />);
    expect(screen.queryByText(OLDER_LINE)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(switchStreamInstance).not.toHaveBeenCalled();
  });
});
