import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import { useDoQuote } from "@/components/transactions/do/doFlow";
import type { Quote } from "@/lib/chain-transactions/flow";

/**
 * The fee a /transactions/do form shows (doFlow.ts useDoQuote): only the
 * fee of the change now in the form, never the one before an edit, so
 * Continue can't go on with a fee read for another change.
 */

const mockQuote = jest.fn<Promise<Quote>, unknown[]>();
jest.mock("@/lib/chain-transactions/flow", () => ({
  ...jest.requireActual("@/lib/chain-transactions/flow"),
  quote: (...args: unknown[]) => mockQuote(...args),
}));

const SHOWN: Quote = { about: 10n, most: 20n, maxWork: 100n, cover: null };

function feeFor(client: QueryClient) {
  return renderHook(
    ({ key }: { readonly key: string }) =>
      useDoQuote({
        key,
        makeAsk: () => {
          throw new Error("the probe is mocked");
        },
        wallet: null,
        opType: 0x0901,
        sponsorable: false,
        now: 0,
      }),
    {
      initialProps: { key: "first" },
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
}

beforeEach(() => {
  mockQuote.mockReset();
  mockQuote.mockResolvedValue(SHOWN);
});

describe("useDoQuote", () => {
  it("gives no fee for a change just edited until its own is read", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { result, rerender } = feeFor(client);
    await waitFor(() => expect(result.current.data).toEqual(SHOWN));
    expect(mockQuote).toHaveBeenCalledTimes(1);

    rerender({ key: "edited" });
    // The fee before the edit is still at hand, but isn't this change's.
    expect(result.current.data).toBeUndefined();

    await waitFor(() => expect(mockQuote).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.data).toEqual(SHOWN));
    client.clear();
  });
});
