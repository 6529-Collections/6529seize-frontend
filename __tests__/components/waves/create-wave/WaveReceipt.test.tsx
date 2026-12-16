import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import type { Hex } from "viem";
import WaveReceipt from "@/components/waves/create-wave/WaveReceipt";
import { wavesGateway } from "@/lib/chain-waves/gateway";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getWave: jest.fn() },
}));
it("shows only a public Wave receipt and removes it if the Wave leaves the chain", async () => {
  const waveId: Hex = `0x${"ab".repeat(32)}`;
  const controller: Hex = `0x${"cd".repeat(32)}`;
  jest
    .mocked(wavesGateway.getWave)
    .mockResolvedValueOnce({
      waveId,
      controller,
      status: "open",
      version: 3,
      legacyId: null,
      policyVersion: 1,
    })
    .mockResolvedValueOnce(null);
  const client = new QueryClient();
  const { container, unmount } = render(
    <QueryClientProvider client={client}>
      <WaveReceipt waveId={waveId} />
    </QueryClientProvider>
  );
  expect(await screen.findByText(/Version 3/)).toBeInTheDocument();
  expect(container).toHaveTextContent(waveId);
  expect(container).not.toHaveTextContent(controller);
  expect(screen.queryByRole("link")).toBeNull();
  await act(async () => {
    await client.refetchQueries();
  });
  expect(
    await screen.findByText(/Checking whether your wave is still in a block/)
  ).toBeInTheDocument();
  expect(container).not.toHaveTextContent(waveId);
  unmount();
  client.clear();
});
