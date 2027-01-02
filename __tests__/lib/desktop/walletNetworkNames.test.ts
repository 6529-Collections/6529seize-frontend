import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { cancelEndsMs } from "@/lib/chain-identity/controlChanges";
import {
  cancelEndsInTime,
  readDecisionName,
  readFeeCurrency,
  readIdentityName,
  readWaitingChange,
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

  it.each([
    ["t-riverbot", "T-riverbot"],
    ["t-_river__boat1", "T-_river__boat1"],
    ["t-1234567", null],
    ["t-12345678901234", null],
    ["t-river-bot", null],
    ["T-riverbot", null],
  ])("formats only canonical gateway handles for %s", async (handle, name) => {
    answer({ [`/v1/identities/${ID}`]: { data: { handle } } });
    const signal = new AbortController().signal;
    await expect(readIdentityName(ID, signal)).resolves.toBe(name);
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

  it("keeps the joiners and selectors emoji use, and drops other hidden characters", async () => {
    answer({
      [`/v1/waves/${WAVE}`]: { data: { legacyId: UUID } },
      [`/api/waves/${UUID}`]: {
        name: "\u202eGarden\u200b 👩\u200d🌾 ❤\ufe0f",
      },
    });
    await expect(
      readWaveName(WAVE, new AbortController().signal)
    ).resolves.toBe("Garden 👩\u200d🌾 ❤\ufe0f");
  });

  it("gives no name when a lookup fails", async () => {
    answer({});
    await expect(
      readWaveName(WAVE, new AbortController().signal)
    ).resolves.toBeNull();
  });

  describe("a decision's name", () => {
    const DECISION = `0x${"da".repeat(32)}`;
    const COMPETITION = `/api/v3/waves/${UUID}/competitions/${DECISION}`;
    const gatewayAnswers = {
      [`/v1/decisions/${DECISION}`]: { data: { waveId: WAVE, number: 77 } },
      [`/v1/waves/${WAVE}`]: { data: { legacyId: UUID } },
      [`/api/waves/${UUID}`]: { name: "Main Stage" },
    };

    it("reads its title from the 6529 API by its 6529 Network id, without hidden characters", async () => {
      const fetchMock = answer({
        ...gatewayAnswers,
        [COMPETITION]: {
          wave_id: UUID,
          chain_id: DECISION,
          title: "‮Spring​ Open",
        },
      });
      await expect(
        readDecisionName(DECISION, new AbortController().signal)
      ).resolves.toEqual({
        wave: "Main Stage",
        title: "Spring Open",
        number: "77",
      });
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
        `https://gateway.example/v1/decisions/${DECISION}?at=head`
      );
    });

    it.each([
      ["another decision", { wave_id: UUID, chain_id: `0x${"db".repeat(32)}` }],
      [
        "another wave's",
        { wave_id: "00000000-0000-0000-0000-000000000000", chain_id: DECISION },
      ],
    ])("shows no title from %s", async (_name, competition) => {
      answer({
        ...gatewayAnswers,
        [COMPETITION]: { ...competition, title: "Other" },
      });
      await expect(
        readDecisionName(DECISION, new AbortController().signal)
      ).resolves.toEqual({ wave: "Main Stage", title: null, number: "77" });
    });

    it("gives the number alone for a wave the 6529 API doesn't have, and null with nothing", async () => {
      answer({
        [`/v1/decisions/${DECISION}`]: { data: { waveId: WAVE, number: 77 } },
      });
      await expect(
        readDecisionName(DECISION, new AbortController().signal)
      ).resolves.toEqual({ wave: null, title: null, number: "77" });
      answer({ [`/v1/decisions/${DECISION}`]: { data: { waveId: WAVE } } });
      await expect(
        readDecisionName(DECISION, new AbortController().signal)
      ).resolves.toBeNull();
      // An id in upper case reads the same record.
      answer(gatewayAnswers);
      await expect(
        readDecisionName(`0x${"DA".repeat(32)}`, new AbortController().signal)
      ).resolves.toMatchObject({ number: "77" });
    });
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

  describe("the waiting change a cancel names", () => {
    const CHANGE = `0x${"c4".repeat(32)}` as const;
    const JOINING = `0x${"44".repeat(20)}`;
    // Due at 2026-12-10 13:00 UTC: it applies from 2026-12-11 00:00 UTC.
    const DUE_MS = Date.UTC(2026, 11, 10, 13);
    const control = (pending: unknown) => ({
      [`/v1/identities/${ID}/control`]: { data: { pending } },
    });

    it("reads it from the identity's control read at the head", async () => {
      const fetchMock = answer(
        control([
          { changeId: `0x${"c5".repeat(32)}`, kind: "remove", dueMs: 1 },
          {
            changeId: CHANGE.toUpperCase().replace("0X", "0x"),
            kind: "join",
            wallet: JOINING.toUpperCase().replace("0X", "0x"),
            dueMs: DUE_MS,
          },
        ])
      );
      await expect(
        readWaitingChange(ID, CHANGE, new AbortController().signal)
      ).resolves.toEqual({
        kind: "join",
        wallet: JOINING,
        appliesFromMs: Date.UTC(2026, 11, 11),
        cancelEndsMs: Date.UTC(2026, 11, 10, 23, 59),
      });
      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        `https://gateway.example/v1/identities/${ID}/control?at=head`
      );
    });

    it("names a first policy or an unknown kind without a wallet", async () => {
      answer(
        control([
          { changeId: CHANGE, kind: "something", wallet: JOINING, dueMs: 0 },
        ])
      );
      await expect(
        readWaitingChange(ID, CHANGE, new AbortController().signal)
      ).resolves.toEqual({
        kind: "other",
        wallet: null,
        appliesFromMs: 86_400_000,
        cancelEndsMs: 86_340_000,
      });
    });

    it("ends a cancel where the identity page does: a minute before the change applies", async () => {
      answer(
        control([
          { changeId: CHANGE, kind: "join", wallet: JOINING, dueMs: DUE_MS },
        ])
      );
      const change = await readWaitingChange(
        ID,
        CHANGE,
        new AbortController().signal
      );
      if (change === null || change === "notWaiting") throw new Error("read");
      expect(change.cancelEndsMs).toBe(cancelEndsMs(DUE_MS));
      const ends = BigInt(change.cancelEndsMs);
      expect(cancelEndsInTime(change, ends - 3_600_000n)).toBe(true);
      expect(cancelEndsInTime(change, ends)).toBe(true);
      expect(cancelEndsInTime(change, ends + 1n)).toBe(false);
      expect(cancelEndsInTime(change, BigInt(change.appliesFromMs))).toBe(
        false
      );
      expect(cancelEndsInTime(change, null)).toBe(false);
    });

    it("says when the identity has no such change waiting", async () => {
      answer(control([]));
      await expect(
        readWaitingChange(ID, CHANGE, new AbortController().signal)
      ).resolves.toBe("notWaiting");
    });

    it("gives nothing for a malformed answer or a failed read", async () => {
      const signal = new AbortController().signal;
      answer(control([{ changeId: CHANGE, kind: "join", dueMs: DUE_MS }]));
      await expect(readWaitingChange(ID, CHANGE, signal)).resolves.toBeNull();
      answer(control([{ changeId: CHANGE, kind: "remove", dueMs: "soon" }]));
      await expect(readWaitingChange(ID, CHANGE, signal)).resolves.toBeNull();
      answer({});
      await expect(readWaitingChange(ID, CHANGE, signal)).resolves.toBeNull();
    });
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
