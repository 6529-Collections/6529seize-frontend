import { render, waitFor } from "@testing-library/react";
import { LazySettleResult } from "@/components/chain-waves/settle/LazySettleResult";

let mockLoaded = 0;
jest.mock("@/components/chain-waves/settle/SettleResultSlot", () => {
  mockLoaded += 1;
  throw new Error("Loading chunk 76 failed.");
});

it("shows nothing when the check's own chunk doesn't load", async () => {
  const { container } = render(<LazySettleResult wave={{ id: "wave" }} />);
  await waitFor(() => expect(mockLoaded).toBe(1));
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});
