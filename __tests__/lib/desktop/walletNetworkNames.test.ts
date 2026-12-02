import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  readFeeCurrency,
  readIdentityName,
  readWaveName,
} from "@/lib/desktop/wallet-network/names";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

const ID = `0x${"11".repeat(32)}` as const;
const WAVE = `0x${"05".repeat(32)}`;
const UUID = "1671d298-91fa-4b9f-9600-900dfbb057cf";

function answer(byPath: Record<string, unknown>) {
  const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const body = byPath[url.pathname];
    return { ok: body !== undefined, json: async () => body ?? {} };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe("6529 Network names for the browser wallet page", () => {
  beforeEach(() => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
  });
  afterAll(() => setTestPublicEnv({}));

  it("reads at the gateway's head and shows only handles of the handle form", async () => {
    const fetchMock = answer({
      [`/v1/identities/${ID}`]: { data: { handle: "punk6529" } },
    });
    const signal = new AbortController().signal;
    await expect(readIdentityName(ID, signal)).resolves.toBe("punk6529");
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      `https://gateway.example/v1/identities/${ID}?at=head`
    );
    answer({ [`/v1/identities/${ID}`]: { data: { handle: "Not A Handle" } } });
    await expect(readIdentityName(ID, signal)).resolves.toBeNull();
  });

  it("reads wave names from the 6529 API's /api path and cuts long ones", async () => {
    const long = "W".repeat(120);
    answer({
      [`/v1/waves/${WAVE}`]: { data: { legacyId: UUID } },
      [`/api/waves/${UUID}`]: { name: long },
    });
    const name = await readWaveName(WAVE, new AbortController().signal);
    expect(name).toBe(`${"W".repeat(80)}…`);
  });

  it("gives no name when a lookup fails", async () => {
    answer({});
    await expect(
      readWaveName(WAVE, new AbortController().signal)
    ).resolves.toBeNull();
  });

  it("gives up on the fee token after the timeout", async () => {
    jest.useFakeTimers();
    try {
      globalThis.fetch = jest.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError"))
            );
          })
      ) as unknown as typeof fetch;
      const pending = readFeeCurrency(new AbortController().signal);
      await jest.advanceTimersByTimeAsync(15_000);
      await expect(pending).resolves.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("has no fee token to read without a gateway", async () => {
    setTestPublicEnv({});
    const fetchMock = answer({});
    await expect(
      readFeeCurrency(new AbortController().signal)
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
