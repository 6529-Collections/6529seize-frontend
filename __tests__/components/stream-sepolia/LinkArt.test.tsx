import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LinkArt } from "@/components/stream-sepolia/LinkArt";
import { artLinkOffer } from "@/lib/stream/artLink";
import { fetchVerifiedIpfsFile } from "@/lib/stream/ipfs";

jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  useStreamWallet: () => ({ address: "0x1111111111111111111111111111111111111111" }),
}));
jest.mock("@/components/stream-sepolia/OneOfOnePanel", () => ({ CARD: "" }));
jest.mock("@/components/stream-sepolia/createShared", () => ({ FIELD_LABEL: "", HINT: "" }));
jest.mock("@/components/stream-sepolia/TxAction", () => ({
  TxAction: ({ label, disabled }: { label: string; disabled: boolean }) => (
    <button type="button" disabled={disabled}>{label}</button>
  ),
}));
jest.mock("@/lib/stream/instances", () => ({ getStreamInstance: () => ({ name: "test" }) }));
jest.mock("@/lib/stream/artLink", () => ({ artLinkOffer: jest.fn() }));
jest.mock("@/lib/stream/ipfs", () => ({
  isStreamIpfsUri: (uri: string) => uri.startsWith("ipfs://baf") && uri.length === 66,
  fetchVerifiedIpfsFile: jest.fn(),
}));

const uri = "ipfs://bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";

function show(known: string | null) {
  jest.mocked(artLinkOffer).mockResolvedValue({ uri: known, fileId: "0x11", sha256: "0x22", bytes: 3 });
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <LinkArt token="0x2222222222222222222222222222222222222222" tokenId={1n} />
    </QueryClientProvider>
  );
}

it("rechecks a remembered address after propagation without allowing an unverified link", async () => {
  const user = userEvent.setup();
  jest.mocked(fetchVerifiedIpfsFile)
    .mockResolvedValueOnce({ ok: false, reason: "unreachable" })
    .mockResolvedValueOnce({ ok: true, bytes: new Uint8Array([1, 2, 3]) });
  show(uri);
  const retry = await screen.findByRole("button", { name: "Try again" });
  const link = screen.getByRole("button", { name: "Link the art" });
  expect(link).toBeDisabled();
  await user.click(retry);
  await waitFor(() => expect(link).toBeEnabled());
  expect(fetchVerifiedIpfsFile).toHaveBeenCalledTimes(2);
});

it("waits for blur to explain an incomplete address and associates the message with its input", async () => {
  const user = userEvent.setup();
  show(null);
  const field = await screen.findByRole("textbox", { name: "IPFS address" });
  await user.type(field, "ipfs://b");
  expect(screen.queryByText(/This is not an IPFS address/)).not.toBeInTheDocument();
  await user.tab();
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(field).toHaveAccessibleDescription(/This is not an IPFS address/);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
