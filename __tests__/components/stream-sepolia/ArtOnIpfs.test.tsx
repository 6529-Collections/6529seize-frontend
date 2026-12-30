import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ArtOnIpfs } from "@/components/stream-sepolia/ArtOnIpfs";
import { rememberArtAddress } from "@/lib/stream/artLink";
import type { Draft } from "@/lib/stream/createDraft";
import { IpfsArtError, storeArtOnIpfs, type ArtPins } from "@/lib/stream/ipfsArt";

const mockAuth = {
  connectedProfile: null as { handle: string | null } | null,
  isAuthenticated: false,
  fetchingProfile: false,
  requestAuth: jest.fn(() => Promise.resolve({ success: true })),
};

jest.mock("@/components/auth/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
jest.mock("@/components/stream-sepolia/createShared", () => ({ LINK: "" }));
jest.mock("@/components/dotLoader/DotLoader", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/stream/artLink", () => ({ rememberArtAddress: jest.fn() }));
jest.mock("@/lib/stream/ipfsArt", () => {
  class IpfsArtError extends Error {
    readonly problem: string;
    constructor(problem: string, message: string) {
      super(message);
      this.problem = problem;
    }
  }
  return { IpfsArtError, storeArtOnIpfs: jest.fn() };
});

const mockStore = jest.mocked(storeArtOnIpfs);
const VIEWER = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const;
const URI = "ipfs://bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";
const original = { bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", name: "art.png" };
const draft = {
  storage: "ipfs",
  media: { bytes: new Uint8Array([1]), mimeType: "image/png", original },
  moreWorks: [],
} as unknown as Draft;
const pinned = (bytes: Uint8Array) => ({ uri: URI, bytes, mimeType: "image/png", sha256: `0x${"ab".repeat(32)}` as const });

/** The run, as the create page draws it: here it only says what it was given. */
const run = (pins: ArtPins | null) => <p data-testid="run">{pins ? `run with ${pins.map((pin) => pin?.uri ?? "on chain").join(", ")}` : "run on chain"}</p>;

function show(shown: Draft = draft) {
  const onUseChain = jest.fn();
  render(
    <ArtOnIpfs draft={shown} viewer={VIEWER} onUseChain={onUseChain}>
      {run}
    </ArtOnIpfs>
  );
  return { onUseChain };
}

beforeEach(() => {
  mockAuth.connectedProfile = { handle: "artist" };
  mockAuth.isAuthenticated = true;
  mockAuth.fetchingProfile = false;
  mockAuth.requestAuth.mockClear();
  mockStore.mockReset();
  jest.mocked(rememberArtAddress).mockClear();
});

describe("ArtOnIpfs", () => {
  it("shows the run at once when the art goes on chain", () => {
    show({ ...draft, storage: "onchain" } as Draft);
    expect(screen.getByTestId("run")).toHaveTextContent("run on chain");
    expect(screen.queryByRole("button", { name: "Store the art" })).not.toBeInTheDocument();
  });

  it("tells a wallet with no profile so, and offers a profile or the chain, before any run", async () => {
    mockAuth.connectedProfile = { handle: null };
    mockAuth.isAuthenticated = false;
    const { onUseChain } = show();
    expect(screen.getByText(/needs a 6529 profile, and this wallet has none yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up a profile" })).toHaveAttribute("href", `/${VIEWER.toLowerCase()}`);
    expect(screen.queryByRole("button", { name: "Store the art" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
    // Nothing of the run is shown: no wallet prompt comes before the art is stored.
    expect(screen.queryByTestId("run")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Store it on chain instead" }));
    expect(onUseChain).toHaveBeenCalledTimes(1);
  });

  it("asks a wallet that is not signed in to sign in, and stores nothing until it has", async () => {
    mockAuth.isAuthenticated = false;
    show();
    expect(screen.getByText(/needs you signed in to 6529/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Store the art" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("run")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(mockAuth.requestAuth).toHaveBeenCalledTimes(1);
    expect(mockStore).not.toHaveBeenCalled();
  });

  it("offers nothing while the profile is still being read", () => {
    mockAuth.connectedProfile = null;
    mockAuth.isAuthenticated = false;
    mockAuth.fetchingProfile = true;
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Checking your 6529 profile…");
    expect(screen.queryByRole("button", { name: "Store the art" })).not.toBeInTheDocument();
    expect(screen.queryByText(/has none yet/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("run")).not.toBeInTheDocument();
  });

  it("stores the picked file, then shows the run with the pinned art", async () => {
    mockStore.mockResolvedValue(pinned(original.bytes));
    show();
    expect(screen.getByText(/Your wallet is not asked for anything in this step/)).toBeInTheDocument();
    expect(screen.queryByTestId("run")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Store the art" }));
    await waitFor(() => expect(screen.getByTestId("run")).toHaveTextContent(`run with ${URI}`));
    expect(mockStore).toHaveBeenCalledTimes(1);
    expect(mockStore.mock.calls[0]![0].file).toBe(original);
    expect(screen.getByRole("status")).toHaveTextContent("The art is on IPFS, and this page read it back and checked it.");
    // The stored file is the picked one, byte for byte: nothing more to say.
    expect(screen.getByRole("status")).not.toHaveTextContent(/hidden details/);
    expect(screen.getByRole("status")).toHaveFocus();
    // The address is kept on this device for the link from the work's page.
    expect(rememberArtAddress).toHaveBeenCalledWith(`0x${"ab".repeat(32)}`, URI);
  });

  it("says where the upload stands while it runs", async () => {
    let finish: (art: ReturnType<typeof pinned>) => void = () => undefined;
    mockStore.mockImplementation((args) => {
      args.onStage?.("uploading", 40);
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    show();
    await userEvent.click(screen.getByRole("button", { name: "Store the art" }));
    expect(await screen.findByText("Uploading… 40%")).toBeInTheDocument();
    // While it runs there is no way to press it twice, and no switch to the chain.
    expect(screen.queryByRole("button", { name: "Store it on chain instead" })).not.toBeInTheDocument();
    finish(pinned(original.bytes));
    await waitFor(() => expect(screen.getByTestId("run")).toBeInTheDocument());
  });

  it("says so when 6529 removed hidden details, so the stored file is not the picked one", async () => {
    mockStore.mockResolvedValue(pinned(new Uint8Array([2, 3])));
    show();
    await userEvent.click(screen.getByRole("button", { name: "Store the art" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/removed hidden details from the image/));
  });

  it("says what went wrong in a sentence, and tries again without starting over", async () => {
    mockStore.mockRejectedValueOnce(new IpfsArtError("hashMismatch", "the pinned file does not hash to what the pin reported"));
    show();
    await userEvent.click(screen.getByRole("button", { name: "Store the art" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("What IPFS returned is not the file 6529 said it pinned");
    expect(screen.queryByTestId("run")).not.toBeInTheDocument();

    mockStore.mockResolvedValue(pinned(original.bytes));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByTestId("run")).toBeInTheDocument());
    // The second try is handed what the first got done.
    expect(mockStore.mock.calls[1]![0].progress).toBe(mockStore.mock.calls[0]![0].progress);
  });

  it.each(["status 502", "status 504", "no answer"])("offers a retry before the wallet step after a pin error (%s)", async (reason) => {
    mockStore.mockRejectedValueOnce(new IpfsArtError("node", `the pin request failed (${reason})`)).mockResolvedValueOnce(pinned(original.bytes));
    show();
    await userEvent.click(screen.getByRole("button", { name: "Store the art" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You won’t need to upload it again.");
    expect(screen.getByRole("alert")).toHaveTextContent("If you leave this page or change files, you may need to upload again.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(screen.queryByTestId("run")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByTestId("run");
    expect(mockStore).toHaveBeenCalledTimes(2);
    expect(mockStore.mock.calls[1]![0].progress).toBe(mockStore.mock.calls[0]![0].progress);
  });

  it("shows the upload's own sentence when the upload was refused", async () => {
    mockStore.mockRejectedValue(new IpfsArtError("refused", "You have reached today's upload limit."));
    show();
    await userEvent.click(screen.getByRole("button", { name: "Store the art" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You have reached today's upload limit.");
  });
});
