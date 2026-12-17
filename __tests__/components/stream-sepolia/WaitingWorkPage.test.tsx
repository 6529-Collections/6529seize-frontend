import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react/pure";
import type { ReactNode } from "react";

import { ReadyToStart } from "@/components/stream-sepolia/ReadyToStart";
import { WaitingWorkPage } from "@/components/stream-sepolia/WaitingWorkPage";
import { publishStartedWork, startFromFile } from "@/lib/stream/startShelf";

afterEach(cleanup);

const mockPush = jest.fn();
const mockRead = jest.fn();
const mockWallet = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/i18n/messages", () => ({ t: (_: string, key: string) => key, tRich: () => null }));
jest.mock("@/i18n/namespaces/stream-sepolia", () => ({}));
jest.mock("@/i18n/namespaces/stream-sepolia-ipfs", () => ({}));
jest.mock("@/components/the-memes/theMemesLayout", () => ({ THE_MEMES_GRID_CLASS_NAME: "" }));
jest.mock("@/lib/stream/startShelf", () => ({ startFromFile: jest.fn(), publishStartedWork: jest.fn() }));
jest.mock("@/components/stream-sepolia/useStreamData", () => ({
  usePendingStarts: () => mockRead(),
  useStartPreview: () => ({ data: { title: "Fresh work", artStored: true } }),
  useSaleTerms: () => ({}),
}));
jest.mock("@/components/stream-sepolia/StreamIdentity", () => ({ StreamIdentity: () => null }));
jest.mock("@/components/stream-sepolia/StreamLoading", () => ({ StreamLoading: () => null }));
jest.mock("@/components/stream-sepolia/StreamNav", () => ({
  STREAM_BASE: "/stream",
  waitingWorkHref: () => "/waiting",
  workHref: ({ tokenId }: { tokenId: bigint }) => "/works/" + tokenId.toString(),
}));
jest.mock("@/components/stream-sepolia/format", () => ({ formatSpan: () => "" }));
jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  useStreamWallet: () => mockWallet(),
  WalletGate: ({ children }: { children: ReactNode }) => <div>connect{children}</div>,
}));
jest.mock("@/components/stream-sepolia/StepRunner", () => ({
  StepRunner: ({ context, steps, onFinished }: {
    context: object;
    steps: { run: (context: object, io: object) => Promise<boolean> }[];
    onFinished: (context: object) => void;
  }) => (
    <button onClick={async () => {
      try {
        for (const step of steps) await step.run(context, {});
        onFinished(context);
      } catch {
        // The real runner leaves Continue available after a failed step.
      }
    }}>continue</button>
  ),
}));

const hash = "0x" + "ab".repeat(32);
const pending = { itemHash: hash, kind: "curated", token: "0x1", item: { parties: [], kind: 0 } };
beforeEach(() => {
  jest.clearAllMocks();
  mockRead.mockReturnValue({ data: [pending] });
  mockWallet.mockReturnValue({ address: "0x2", onSepolia: true });
});

it("displays missing, failed, invalid and wallet-gated starts", () => {
  const { rerender } = render(<WaitingWorkPage itemHash="invalid" />);
  expect(screen.getByText(/waiting.gone/)).toBeInTheDocument();
  mockRead.mockReturnValue({});
  rerender(<WaitingWorkPage itemHash={hash} />);
  expect(screen.getByRole("alert")).toBeInTheDocument();
  mockRead.mockReturnValue({ data: [] });
  rerender(<WaitingWorkPage itemHash={hash} />);
  expect(screen.getByText(/waiting.gone/)).toBeInTheDocument();
  mockRead.mockReturnValue({ data: [pending] });
  mockWallet.mockReturnValue({});
  rerender(<WaitingWorkPage itemHash={"0x" + "AB".repeat(32)} />);
  expect(screen.getByText("connect")).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});

it.each(["shelf", "page"])("retains only the started work for a publication retry on the %s", async (surface) => {
  jest.mocked(startFromFile).mockResolvedValue(9n);
  jest.mocked(publishStartedWork).mockRejectedValueOnce(new Error("not indexed")).mockResolvedValueOnce(true);
  const view = () => surface === "shelf" ? <ReadyToStart kind="curated" /> : <WaitingWorkPage itemHash={hash} />;
  const { rerender } = render(view());
  expect(screen.getByText("streamSepolia.start.status")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(publishStartedWork).toHaveBeenCalledTimes(1));
  mockRead.mockReturnValue({ data: [] });
  mockWallet.mockReturnValue({});
  rerender(view());
  expect(screen.queryByRole("button")).toBeNull();
  mockWallet.mockReturnValue({ address: "0x2", onSepolia: true });
  rerender(view());
  expect(screen.getByText("streamSepolia.start.publish")).toBeInTheDocument();
  expect(screen.queryByText("streamSepolia.start.status")).toBeNull();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/works/9"));
  expect(startFromFile).toHaveBeenCalledTimes(1);
  expect(publishStartedWork).toHaveBeenNthCalledWith(2, pending, 9n, expect.anything());
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByText("streamSepolia.start.publish")).toBeNull();
});
