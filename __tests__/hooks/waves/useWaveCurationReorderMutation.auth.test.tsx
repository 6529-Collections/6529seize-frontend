import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import { useWaveCurationReorderMutation } from "@/hooks/waves/useWaveCurationReorderMutation";
import { getWaveCurationsQueryKey } from "@/hooks/waves/useWaveCurations";
import { commonApiPost } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

const mockAuth = {
  requestAuth: jest.fn(async () => ({ success: false })),
  setToast: jest.fn(),
};
jest.mock("@/components/auth/Auth", () => ({ useAuth: () => mockAuth }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));
jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn() }));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  QueryKey: { WAVE_CURATIONS: "wave-curations" },
}));

it("restores the original order and localizes cancellation without posting", async () => {
  const client = new QueryClient();
  const waveId = "wave";
  const key = getWaveCurationsQueryKey(waveId);
  const first: ApiWaveCuration = {
    id: "first",
    wave_id: waveId,
    group_id: "group",
    name: "First",
    created_at: 1,
    updated_at: 1,
    priority_order: 1,
  };
  const curations = [
    first,
    { ...first, id: "second", name: "Second", priority_order: 2 },
  ];
  client.setQueryData(key, curations);
  const { result } = renderHook(
    () => useWaveCurationReorderMutation({ waveId }),
    {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
  act(() =>
    result.current.reorderCuration({
      curation: first,
      curations,
      targetPriorityOrder: 2,
    })
  );
  await waitFor(() =>
    expect(mockAuth.setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        details: "L’authentification a été annulée.",
      })
    )
  );
  expect(mockAuth.requestAuth).toHaveBeenCalledTimes(1);
  expect(commonApiPost).not.toHaveBeenCalled();
  expect(client.getQueryData(key)).toEqual(curations);
  client.clear();
});
