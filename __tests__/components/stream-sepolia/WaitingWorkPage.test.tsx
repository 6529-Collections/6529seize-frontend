import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react/pure";
import type { ReactNode } from "react";

import { ReadyToStart } from "@/components/stream-sepolia/ReadyToStart";
import { WaitingWorkPage } from "@/components/stream-sepolia/WaitingWorkPage";
import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";
import { publishStartedWork, recoverStart, startFromFile } from "@/lib/stream/startShelf";

afterEach(cleanup);

const mockPush = jest.fn();
const mockRead = jest.fn();
const mockWallet = jest.fn();
const mockInstance = jest.fn();
jest.mock("@/lib/stream/instances", () => ({ getStreamInstance: () => ({ addresses: { stream: mockInstance() } }) }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/i18n/messages", () => ({ t: (_: string, key: string) => key, tRich: () => null }));
jest.mock("@/i18n/namespaces/stream-sepolia", () => ({}));
jest.mock("@/i18n/namespaces/stream-sepolia-ipfs", () => ({}));
jest.mock("@/components/the-memes/theMemesLayout", () => ({ THE_MEMES_GRID_CLASS_NAME: "" }));
jest.mock("@/lib/stream/startFile", () => ({ startCallOf: () => ({ address: "0x3" }) }));
jest.mock("@/lib/stream/startShelf", () => ({ startFromFile: jest.fn(), publishStartedWork: jest.fn(), recoverStart: jest.fn() }));
jest.mock("@/components/utils/button/Button", () => function TestButton({
  children, onClick, disabled,
}: { readonly children: ReactNode; readonly onClick: () => void; readonly disabled: boolean }) {
  return <button type="button" disabled={disabled} onClick={onClick}>{children}</button>;
});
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
jest.mock("@/components/stream-sepolia/format", () => ({ formatSpan: () => "", sepoliaTxUrl: (value: string) => "/tx/" + value }));
jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  useStreamWallet: () => mockWallet(),
  WalletGate: ({ children }: { children: ReactNode }) => <div>connect{children}</div>,
}));
jest.mock("@/components/stream-sepolia/StepRunner", () => ({
  StepRunner: ({ context, steps, onFinished, onDeferred }: {
    context: object;
    steps: { run: (context: object, io: object) => Promise<boolean> }[];
    onFinished: (context: object) => void;
    onDeferred: (context: object, owner: object) => void;
  }) => (
    <button onClick={async () => {
      try {
        const { runAfterReplacement } = jest.requireActual<typeof import("@/components/stream-sepolia/replacedRetry")>("@/components/stream-sepolia/replacedRetry");
        for (const step of steps) {
          await runAfterReplacement({
            run: () => step.run(context, { account: "0x2" }),
            isReplaced: (error) => error instanceof Error && error.message === "outcomeUnknown",
          });
        }
        if (mockWallet().address === "0x2") onFinished(context);
        else onDeferred(context, { account: "0x2", instance: "0x3" });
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

it.each(["shelf", "page"])("keeps the unknown start on the %s and checks it without sending", async (surface) => {
  const sent = "0x1234";
  jest.mocked(startFromFile).mockRejectedValueOnce(new StreamTxError("outcomeUnknown", sent));
  jest.mocked(recoverStart).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(8n);
  jest.mocked(publishStartedWork).mockResolvedValue(true);
  const view = () => surface === "shelf" ? <ReadyToStart kind="curated" /> : <WaitingWorkPage itemHash={hash} />;
  const { rerender } = render(view());
  fireEvent.click(screen.getByRole("button"));
  const retry = await screen.findByText("streamSepolia.retry");
  mockRead.mockReturnValue({ data: [] });
  mockWallet.mockReturnValue({});
  rerender(view());
  expect(screen.getByText("streamSepolia.tx.error.outcomeUnknown")).toBeInTheDocument();
  expect(screen.queryByText("connect")).toBeNull();
  expect(screen.queryByText("streamSepolia.start.status")).toBeNull();
  fireEvent.click(retry);
  await waitFor(() => expect(retry).toBeEnabled());
  expect(recoverStart).toHaveBeenCalledWith(pending, { hash: sent, account: "0x2", target: "0x3" });
  mockWallet.mockReturnValue({ address: "0x2", onSepolia: true });
  rerender(view());
  expect(screen.getByText("streamSepolia.tx.view")).toHaveAttribute("href", "/tx/" + sent);
  fireEvent.click(screen.getByText("streamSepolia.retry"));
  await screen.findByText("streamSepolia.start.publish");
  expect(publishStartedWork).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/works/8"));
  expect(startFromFile).toHaveBeenCalledTimes(1);
  expect(publishStartedWork).toHaveBeenCalledTimes(1);
});

it("clears a verified revert without replaying the transaction", async () => {
  jest.mocked(startFromFile).mockRejectedValueOnce(new StreamTxError("outcomeUnknown", "0x1234"));
  jest.mocked(recoverStart).mockResolvedValueOnce("reverted");
  const { rerender } = render(<WaitingWorkPage itemHash={hash} />);
  fireEvent.click(screen.getByRole("button"));
  await screen.findByText("streamSepolia.retry");
  mockRead.mockReturnValue({ data: [] });
  rerender(<WaitingWorkPage itemHash={hash} />);
  fireEvent.click(screen.getByText("streamSepolia.retry"));
  await screen.findByText(/waiting.gone/);
  expect(startFromFile).toHaveBeenCalledTimes(1);
  expect(publishStartedWork).not.toHaveBeenCalled();
  expect(screen.queryByText("streamSepolia.retry")).toBeNull();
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

it.each(["shelf", "page"])("offers only the published work to its original wallet on the %s", async (surface) => {
  mockInstance.mockReturnValue("0x3");
  jest.mocked(startFromFile).mockResolvedValueOnce(9n);
  jest.mocked(publishStartedWork).mockImplementationOnce(async () => {
    mockWallet.mockReturnValue({ address: "0x4", onSepolia: true });
    mockRead.mockReturnValue({ data: [] });
    return true;
  });
  const view = () => surface === "shelf" ? <ReadyToStart kind="curated" /> : <WaitingWorkPage itemHash={hash} />;
  const { rerender } = render(view());
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  const destination = () => screen.queryByRole("link", { name: "streamSepolia.steps.continue" });
  expect(destination()).toBeNull();
  mockWallet.mockReturnValue({ address: "0x2", onSepolia: true });
  mockInstance.mockReturnValue("0x5");
  rerender(view());
  expect(destination()).toBeNull();
  mockInstance.mockReturnValue("0x3");
  rerender(view());
  expect(destination()).toHaveAttribute("href", "/works/9");
  expect(screen.queryByRole("button")).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
  expect(startFromFile).toHaveBeenCalledTimes(1);
  expect(publishStartedWork).toHaveBeenCalledTimes(1);
});
