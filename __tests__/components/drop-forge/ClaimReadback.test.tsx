import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import ClaimReadback from "@/components/drop-forge/craft/sections/ClaimReadback";
import { checkPublication } from "@/components/drop-forge/craft/sections/claim-readback";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/drop-forge/craft/sections/claim-readback", () => ({
  ...jest.requireActual(
    "@/components/drop-forge/craft/sections/claim-readback"
  ),
  checkPublication: jest.fn(),
}));
const check = jest.mocked(checkPublication);
const claim = {
  claim_id: 595,
  contract: "collection",
  name: "Artwork",
  image_details: { bytes: 3 },
  image_location: "i".repeat(43),
  metadata_location: "m".repeat(43),
} as MintingClaim;
function ui(client: QueryClient, card: MintingClaim) {
  return (
    <QueryClientProvider client={client}>
      <ClaimReadback claim={card} />
    </QueryClientProvider>
  );
}
beforeEach(() => jest.resetAllMocks());
it("shows a confirmed header separately from a failed download and rechecks without posting", async () => {
  check
    .mockResolvedValueOnce({ block: 123, downloaded: false, verified: false })
    .mockResolvedValue({ block: "pending", downloaded: true, verified: true });
  render(ui(new QueryClient(), claim));
  expect(await screen.findByText("123")).toBeInTheDocument();
  expect(screen.getAllByText("No")).toHaveLength(2);
  expect(screen.getByText("Pending")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Readiness check failed"
  );
  fireEvent.click(screen.getByRole("button", { name: "Check files" }));
  await waitFor(() => expect(check).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(screen.getAllByText("Pending")).toHaveLength(3));
  expect(screen.queryByText("No")).toBeNull();
});
it("clears a prior result for a different card and waits for a click before large downloads", async () => {
  const client = new QueryClient();
  check.mockResolvedValue({ block: 123, downloaded: true, verified: true });
  const { rerender } = render(ui(client, claim));
  await screen.findAllByText("123");
  const next = {
    ...claim,
    claim_id: 596,
    image_details: { bytes: 6000000 },
  } as MintingClaim;
  rerender(ui(client, next));
  expect(screen.queryByText("123")).toBeNull();
  expect(check).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Pending")).toBeNull();
  expect(screen.getAllByText("Not checked")).toHaveLength(6);
  fireEvent.click(screen.getByRole("button", { name: "Check files" }));
  await waitFor(() => expect(check).toHaveBeenCalledTimes(4));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Completed")
  );
});
it("checks metadata even with an unsized animation and never calls an error a pending block", async () => {
  check.mockRejectedValueOnce(new Error("read failed"));
  render(
    ui(new QueryClient(), { ...claim, animation_location: "a".repeat(43) })
  );
  await screen.findByRole("alert");
  expect(check.mock.calls[0]?.[0].kind).toBe("metadata");
  expect(screen.queryByText("Pending")).toBeNull();
  expect(screen.getAllByText("Unavailable")).toHaveLength(9);
});
