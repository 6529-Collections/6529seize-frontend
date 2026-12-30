import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react/pure";
import type { ReactNode } from "react";

import { CreateRunError } from "@/lib/stream/createErrors";
import { sendCreation } from "@/components/stream-sepolia/sendCreation";
import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";
import { StepRunner, type Step } from "@/components/stream-sepolia/StepRunner";

const mockInvalidate = jest.fn();
const mockSigner = jest.fn();
const mockWrite = jest.fn();
const mockAccount = jest.fn();
const mockInstance = jest.fn();
jest.mock("@/components/stream-sepolia/sendCreation", () => ({ sendCreation: jest.fn() }));
jest.mock("wagmi", () => ({
  useConfig: () => ({}),
  useWriteContract: () => ({ writeContractAsync: mockWrite }),
  useSignTypedData: () => ({ signTypedDataAsync: mockSigner }),
}));
jest.mock("wagmi/actions", () => ({ getAccount: () => mockAccount() }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: mockInvalidate }) }));
jest.mock("@/lib/stream/instances", () => ({ getStreamInstance: () => ({ addresses: { stream: mockInstance() } }) }));
jest.mock("@/lib/stream/clientSource", () => ({ STREAM_CHAIN: { id: 11155111 } }));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/i18n/messages", () => ({ t: (_: string, key: string) => key }));
jest.mock("@/i18n/namespaces/stream-sepolia", () => ({}));
jest.mock("@/i18n/namespaces/stream-sepolia-ipfs", () => ({}));
jest.mock("@/components/stream-sepolia/format", () => ({ sepoliaTxUrl: (hash: string) => "/receipt/" + hash }));
jest.mock("@/components/stream-sepolia/useWalletTransaction", () => ({ useWalletTransaction: () => null }));
jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  useStreamWallet: () => mockAccount(),
  WalletGate: ({ children }: { readonly children: ReactNode }) => children,
}));
jest.mock("@/components/utils/button/Button", () => function TestButton({
  children, onClick, disabled,
}: { readonly children: ReactNode; readonly onClick: () => void; readonly disabled: boolean }) {
  return <button type="button" disabled={disabled} onClick={onClick}>{children}</button>;
});

const original = { isConnected: true, chainId: 11155111, address: "0x1234" };
const hash = "0x1111111111111111111111111111111111111111111111111111111111111111";
const check = "streamSepolia.steps.check";
const send = jest.mocked(sendCreation);
beforeEach(() => {
  jest.clearAllMocks();
  mockInvalidate.mockReset();
  mockAccount.mockReturnValue(original);
  mockInstance.mockReturnValue("0xaaaa");
});
afterEach(cleanup);

function mount() {
  const context = { recorded: false };
  const steps: Step<typeof context>[] = [
    {
      id: "collection",
      label: "Collection",
      run: async (ctx, io) => {
        if (ctx.recorded) return false;
        await io.send({ address: "0x0123", abi: [], functionName: "createCollection" });
        return true;
      },
    },
    {
      id: "sign",
      label: "Sign",
      run: async (_ctx, io) => {
        await io.signTypedData({});
        return true;
      },
    },
  ];
  const view = () => <StepRunner protectCreation steps={steps} context={context} startLabel="Create" />;
  const mounted = render(view());
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  return { context, refresh: () => mounted.rerender(view()) };
}

it("checks an interrupted wallet step without a hash or another prompt and waits for explicit Continue", async () => {
  send.mockRejectedValueOnce(new StreamTxError("creationUnknown"));
  const { context } = mount();
  const button = await screen.findByRole("button", { name: check });
  context.recorded = true;
  fireEvent.click(button);
  const resume = await screen.findByRole("button", { name: "streamSepolia.steps.continue" });
  expect(send).toHaveBeenCalledTimes(1);
  expect(mockSigner).not.toHaveBeenCalled();
  expect(mockWrite).not.toHaveBeenCalled();
  fireEvent.click(resume);
  await waitFor(() => expect(mockSigner).toHaveBeenCalledTimes(1));
  expect(send).toHaveBeenCalledTimes(1);
});

it("preserves the explorer link when a read still shows a missing call", async () => {
  send.mockRejectedValueOnce(new StreamTxError("creationUnknown", hash));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: check }));
  expect(await screen.findByText("streamSepolia.tx.error.creationChecked")).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/receipt/" + hash);
  expect(send).toHaveBeenCalledTimes(1);
  expect(mockSigner).not.toHaveBeenCalled();
});

it.each(["gateClosed", "contentMinted", "packageRevoked"])("explains %s without offering another wallet call", async (reason) => {
  const run = jest.fn()
    .mockRejectedValueOnce(new StreamTxError("creationUnknown", hash))
    .mockRejectedValueOnce(new CreateRunError(reason, "cannot proceed"));
  render(<StepRunner protectCreation steps={[{ id: "read", label: "Read", run }]} context={{}} startLabel="Start" />);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  fireEvent.click(await screen.findByRole("button", { name: check }));
  expect(await screen.findByText("streamSepolia.tx.error." + reason)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: check })).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/receipt/" + hash);
  expect(mockSigner).not.toHaveBeenCalled();
  expect(mockWrite).not.toHaveBeenCalled();
});

it("keeps a failed confirmation read-only and preserves its hash after recovery", async () => {
  const run = jest.fn()
    .mockRejectedValueOnce(new StreamTxError("creationUnknown", hash))
    .mockRejectedValueOnce(Object.assign(new Error("confirming"), { errorName: "pendingStart" }))
    .mockRejectedValueOnce(new StreamTxError("creationUnknown"))
    .mockResolvedValueOnce(false);
  const finish = jest.fn();
  render(<StepRunner protectCreation steps={[{ id: "read", label: "Read", run }]} context={{}} startLabel="Start" onFinished={finish} />);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  for (let read = 0; read < 3; read++) {
    const button = await screen.findByRole("button", { name: check });
    expect(screen.getByRole("link")).toHaveAttribute("href", "/receipt/" + hash);
    expect(finish).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(button); });
  }
  expect(finish).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("link")).toHaveAttribute("href", "/receipt/" + hash);
  expect(mockSigner).not.toHaveBeenCalled();
  expect(mockWrite).not.toHaveBeenCalled();
});

it.each([false, true])("keeps Check progress after a wallet switch during a read (rejected: %s)", async (reject) => {
  const finish = jest.fn();
  const run = jest.fn().mockRejectedValueOnce(new StreamTxError("creationUnknown", hash)).mockImplementationOnce(async () => {
    mockAccount.mockReturnValue({ ...original, chainId: 1 });
    if (reject) throw new Error("read failed");
    return false;
  });
  render(<StepRunner protectCreation steps={[{ id: "read", label: "Read", run }]} context={{}} startLabel="Start" onFinished={finish} />);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  fireEvent.click(await screen.findByRole("button", { name: check }));
  expect(await screen.findByText("streamSepolia.tx.error.creationWallet")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: check })).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/receipt/" + hash);
  expect(finish).not.toHaveBeenCalled();
});

it.each([
  { checking: false, change: "unmount" },
  { checking: true, change: "unmount" },
  { checking: false, change: "wallet" },
  { checking: true, change: "wallet" },
  { checking: false, change: "none" },
  { checking: true, change: "none" },
])("finishes only for the same runner after refresh ($change, checking: $checking)", async ({ checking, change }) => {
  const finish = jest.fn();
  const run = jest.fn().mockResolvedValue(false);
  if (checking) run.mockRejectedValueOnce(new StreamTxError("creationUnknown", hash));
  const runner = (id: string) => (
    <StepRunner protectCreation steps={[{ id: "read", label: "Read", run }]} context={{ id }} startLabel="Start" onFinished={finish} />
  );
  const view = render(runner("original"));
  const start = screen.getByRole("button", { name: "Start" });
  if (checking) fireEvent.click(start);
  const button = checking ? await screen.findByRole("button", { name: check }) : start;
  mockInvalidate.mockImplementationOnce(async () => {
    if (change === "unmount") view.unmount();
    if (change === "wallet") mockAccount.mockReturnValue({ ...original, address: "0x5678" });
  });
  await act(async () => { fireEvent.click(button); });
  expect(mockInvalidate).toHaveBeenCalledTimes(checking ? 2 : 1);
  expect(finish).toHaveBeenCalledTimes(change === "none" ? 1 : 0);
  if (change === "wallet") {
    const resume = () => screen.getByRole("button", { name: "streamSepolia.steps.continue" });
    await act(async () => { fireEvent.click(resume()); });
    expect(finish).not.toHaveBeenCalled();
    mockAccount.mockReturnValue(original);
    // The stale button is still bound to the other account.
    await act(async () => { fireEvent.click(resume()); });
    expect(finish).not.toHaveBeenCalled();
    // A real useAccount subscription renders the returned wallet address.
    view.rerender(runner("new props"));
    await act(async () => { fireEvent.click(resume()); });
    expect(finish).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledWith({ id: "original" });
    expect(screen.queryByRole("button")).toBeNull();
    expect(run).toHaveBeenCalledTimes(checking ? 2 : 1);
    expect(mockWrite).not.toHaveBeenCalled();
    expect(mockSigner).not.toHaveBeenCalled();
  }
});

it.each(["account", "chain", "instance"])("pauses before recovery on a changed %s", async (field) => {
  send.mockRejectedValueOnce(new StreamTxError("creationUnknown", hash));
  const { refresh } = mount();
  await screen.findByRole("button", { name: check });
  if (field === "account") mockAccount.mockReturnValue({ ...original, address: "0x5678" });
  if (field === "chain") mockAccount.mockReturnValue({ ...original, chainId: 1 });
  if (field === "instance") mockInstance.mockReturnValue("0xbbbb");
  refresh();
  fireEvent.click(screen.getByRole("button", { name: check }));
  expect(await screen.findByText("streamSepolia.tx.error.creationWallet")).toBeInTheDocument();
  expect(send).toHaveBeenCalledTimes(1);
  expect(mockSigner).not.toHaveBeenCalled();
});
