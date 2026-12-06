/**
 * @jest-environment node
 */
import { readBrowserRegistrySnapshot } from "@/lib/museum/onchain/browserClient";

describe("readBrowserRegistrySnapshot", () => {
  afterEach(() => jest.restoreAllMocks());

  it("ends the registry read's request when its signal aborts, without a retry", async () => {
    let requested: () => void = () => undefined;
    const firstRequest = new Promise<void>((resolve) => {
      requested = resolve;
    });
    // An RPC endpoint that never answers: only an abort ends the request.
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal) {
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
          }
          requested();
        })
    );
    const controller = new AbortController();
    const read = readBrowserRegistrySnapshot(controller.signal);
    const outcome = read.catch((error: unknown) => error);
    await firstRequest;
    controller.abort();
    const error = (await outcome) as { readonly name?: unknown };
    expect(error.name).toBe("AbortError");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
