import { ApiWave } from "@/generated/models/ApiWave";
import { useWaveBoostedDrops } from "@/hooks/useWaveBoostedDrops";
import { fetchBoostedDropsV2 } from "@/services/api/wave-drops-v2-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

jest.mock("@/services/api/wave-drops-v2-api", () => ({
  fetchBoostedDropsV2: jest.fn(),
}));

it("waits for the wave and then loads its boosted drops through V2", async () => {
  const client = new QueryClient();
  const wave = Object.assign(new ApiWave(), { id: "wave-1" });
  jest.mocked(fetchBoostedDropsV2).mockResolvedValue([]);

  const { result, rerender } = renderHook(
    ({ loadedWave }: { loadedWave?: ApiWave }) =>
      useWaveBoostedDrops({ waveId: wave.id, wave: loadedWave }),
    {
      initialProps: {},
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );

  expect(result.current.fetchStatus).toBe("idle");
  rerender({ loadedWave: wave });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(fetchBoostedDropsV2).toHaveBeenCalledTimes(1);
  expect(fetchBoostedDropsV2).toHaveBeenCalledWith(
    expect.objectContaining({ waveId: wave.id, wave })
  );
});
