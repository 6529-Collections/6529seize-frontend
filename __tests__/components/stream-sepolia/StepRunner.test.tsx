import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react/pure";
import type { ReactNode } from "react";

import { sendCreation } from "@/components/stream-sepolia/sendCreation";
import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";
import { StepRunner, type Step } from "@/components/stream-sepolia/StepRunner";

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
jest.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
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
