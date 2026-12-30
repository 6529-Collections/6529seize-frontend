import type { Hex } from "viem";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  isCountedDecision,
  MAX_LIVE_PAUSES,
  PAUSE_LEAD_MS,
  pauseBlocked,
  pauseToResume,
  pauseWaitsFor,
  RESUME_MIN_WINDOW_MS,
  resumeExpiresAt,
  resumeWaitsFor,
} from "@/lib/chain-waves/decisionPauses";
import { RESULT_MARGIN_MS } from "@/lib/chain-waves/entryEdit";
import type { ChainDecision, ChainPause } from "@/lib/chain-waves/gateway";
import type { NetworkDecisionAdmin } from "@/lib/desktop/wallet-network/checkValues";
import { MAX_START_AHEAD_MS } from "@/lib/desktop/wallet-network/check";
import {
  DECISION_MAX_LIVE_PAUSES,
  DECISION_PAUSE_LEAD_MS,
  DECISION_RESULT_MARGIN_MS,
  DECISION_RESUME_MIN_WINDOW_MS,
  decisionOf,
  isCounted,
  pauseBlockedAt,
  pausesOf,
  pauseToResumeAt,
  readDecisionAdminCheck,
} from "@/lib/desktop/wallet-network/decisionAdmin";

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

const NOW = 1_800_000_100_000;
const DECISION: Hex = `0x${"da".repeat(32)}`;
const WAVE: Hex = `0x${"05".repeat(32)}`;
const SIGNER: Hex = `0x${"11".repeat(32)}`;
const CONTROLLER: Hex = `0x${"c0".repeat(32)}`;
const START = NOW + PAUSE_LEAD_MS;
/** A published decision's next result, an hour away. */
const NEXT_RESULT = NOW + 3_600_000;

type Record_ = Record<string, unknown>;

const chainDecision = (over: Record_ = {}): Record_ => ({
  decisionId: DECISION,
  legacyId: null,
  waveId: WAVE,
  configVersion: 4,
  status: "published",
  kind: "rank",
  config: { firstResult: "1800000000000" },
  due: false,
  nextResultTime: NEXT_RESULT,
  designation: 0,
  ...over,
});

const chainPause = (over: Partial<ChainPause> = {}): ChainPause => ({
  pauseId: 2,
  start: NOW - 60_000,
  end: 0,
  reason: 6,
  version: 1,
  status: "active",
  live: true,
  ...over,
});

interface World {
  readonly decision?: Record_ | null;
  readonly pauses?: readonly ChainPause[] | null;
  readonly controller?: Hex;
  readonly isManager?: boolean | null;
}

const fetched: string[] = [];

/** The gateway at its head: each record under `data`, or a failure for null. */
function gateway({
  decision = chainDecision(),
  pauses = [],
  controller = CONTROLLER,
  isManager = true,
}: World = {}): void {
  fetched.length = 0;
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    fetched.push(`${url.pathname}${url.search}`);
    const answer = (data: unknown) =>
      data === null
        ? { ok: false, json: async () => ({}) }
        : { ok: true, json: async () => ({ data }) };
    switch (url.pathname) {
      case `/v1/decisions/${DECISION}`:
        return answer(decision);
      case `/v1/decisions/${DECISION}/pauses`:
        return answer(pauses === null ? null : { pauses });
      case `/v1/waves/${WAVE}`:
        return answer({ waveId: WAVE, controller, status: "open" });
      case `/v1/waves/${WAVE}/rights/${SIGNER}`:
        return answer(isManager === null ? null : { isManager });
      default:
        return answer(null);
    }
  }) as unknown as typeof fetch;
}

const pauseAdmin = (
  over: Partial<{ expectedConfigVersion: number; start: bigint }> = {}
): NetworkDecisionAdmin => ({
  action: "pause",
  decisionId: DECISION,
  expectedConfigVersion: 4,
  start: BigInt(START),
  ...over,
});
const resumeAdmin = (pauseId = 2, pauseVersion = 1): NetworkDecisionAdmin => ({
  action: "resume",
  decisionId: DECISION,
  pauseId,
  pauseVersion,
});
const archiveAdmin = (expectedConfigVersion = 4): NetworkDecisionAdmin => ({
  action: "archive",
  decisionId: DECISION,
  expectedConfigVersion,
});

/** The check of `admin` signed by `principal`, valid until `expiresAt`. */
const check = (
  admin: NetworkDecisionAdmin,
  expiresAt: number = admin.action === "pause" ? START : NOW + 600_000,
  principal: Hex = SIGNER
) =>
  readDecisionAdminCheck(
    admin,
    principal,
    BigInt(expiresAt),
    new AbortController().signal
  );

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(NOW);
  setTestPublicEnv({
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});
afterAll(() => setTestPublicEnv({}));

describe("a decision's pause, resume or archive on the browser wallet page", () => {
  it("offers a pause of a published decision no pause holds", async () => {
    gateway({ pauses: [chainPause({ end: NOW - 1_000 })] });
    await expect(check(pauseAdmin())).resolves.toEqual({
      kind: "ok",
      action: "pause",
    });
    // Everything at the head; the signer's rights in the decision's wave.
    expect(fetched).toEqual(
      expect.arrayContaining([
        `/v1/decisions/${DECISION}?at=head`,
        `/v1/decisions/${DECISION}/pauses?at=head`,
        `/v1/waves/${WAVE}?at=head`,
        `/v1/waves/${WAVE}/rights/${SIGNER}?at=head`,
      ])
    );
  });

  it("refuses any change from a signer who doesn't manage the wave", async () => {
    gateway({ isManager: false });
    for (const admin of [pauseAdmin(), resumeAdmin(), archiveAdmin()]) {
      await expect(check(admin)).resolves.toEqual({
        kind: "notManager",
        resultAt: null,
      });
    }
  });

  it.each([
    ["a draft", { status: "draft" }, "notPausable"],
    ["an ended decision", { status: "ended" }, "notPausable"],
    ["one that counts no results", { counted: false }, "notPausable"],
    ["a decision counting its result", { due: true }, "counting"],
    ["a decision at another settings version", { configVersion: 5 }, "changed"],
  ])("refuses a pause of %s", async (_name, over, kind) => {
    gateway({ decision: chainDecision(over) });
    await expect(check(pauseAdmin())).resolves.toEqual({
      kind,
      resultAt: null,
    });
  });

  it("refuses a pause while one that lasts until resumed holds or waits", async () => {
    gateway({ pauses: [chainPause({ start: NOW + 3_600_000 })] });
    await expect(check(pauseAdmin())).resolves.toMatchObject({
      kind: "paused",
    });
  });

  it("refuses a pause when as many pauses as the website counts on haven't ended", async () => {
    const pauses = Array.from({ length: DECISION_MAX_LIVE_PAUSES }, (_, i) =>
      chainPause({ pauseId: i + 1, end: NOW + 7_200_000 })
    );
    gateway({ pauses });
    await expect(check(pauseAdmin())).resolves.toMatchObject({
      kind: "pauseLimit",
    });
    gateway({ pauses: pauses.slice(1) });
    await expect(check(pauseAdmin())).resolves.toMatchObject({ kind: "ok" });
  });

  it("refuses a pause that starts within a minute of the next result, and names its time", async () => {
    const soon = START + DECISION_RESULT_MARGIN_MS - 1;
    gateway({ decision: chainDecision({ nextResultTime: soon }) });
    await expect(check(pauseAdmin())).resolves.toEqual({
      kind: "resultSoon",
      resultAt: soon,
    });
    gateway({
      decision: chainDecision({ nextResultTime: soon + 1 }),
    });
    await expect(check(pauseAdmin())).resolves.toMatchObject({ kind: "ok" });
  });

  it("offers a resume of the pause holding results, and says it had started", async () => {
    gateway({ pauses: [chainPause()] });
    await expect(check(resumeAdmin())).resolves.toEqual({
      kind: "ok",
      action: "resume",
      start: NOW - 60_000,
      started: true,
    });
  });

  it("offers the cancel of a pause that hasn't started", async () => {
    gateway({ pauses: [chainPause({ start: NOW + 600_000 })] });
    await expect(check(resumeAdmin())).resolves.toEqual({
      kind: "ok",
      action: "resume",
      start: NOW + 600_000,
      started: false,
    });
  });

  it("resumes only the pause the decision page's Resume removes now", async () => {
    // Pause 2 holds results; pause 3 is planned.
    gateway({
      pauses: [chainPause(), chainPause({ pauseId: 3, start: NOW + 600_000 })],
    });
    await expect(check(resumeAdmin(3))).resolves.toEqual({
      kind: "changed",
      resultAt: null,
    });
    await expect(check(resumeAdmin(2))).resolves.toMatchObject({
      kind: "ok",
      start: NOW - 60_000,
    });
    // Both hold results: the page removes the later to start.
    gateway({
      pauses: [
        chainPause({ start: NOW - 120_000 }),
        chainPause({ pauseId: 3, start: NOW - 60_000 }),
      ],
    });
    await expect(check(resumeAdmin(2))).resolves.toEqual({
      kind: "changed",
      resultAt: null,
    });
    await expect(check(resumeAdmin(3))).resolves.toMatchObject({
      kind: "ok",
      start: NOW - 60_000,
    });
    // Both planned: the page removes the next to start.
    gateway({
      pauses: [
        chainPause({ start: NOW + 600_000 }),
        chainPause({ pauseId: 3, start: NOW + 300_000 }),
      ],
    });
    await expect(check(resumeAdmin(2))).resolves.toMatchObject({
      kind: "changed",
    });
    await expect(check(resumeAdmin(3))).resolves.toMatchObject({
      kind: "ok",
      started: false,
    });
  });

  it("refuses a pause that starts later than the website starts one, allowing for clock skew", async () => {
    gateway();
    const latest = NOW + DECISION_PAUSE_LEAD_MS + Number(MAX_START_AHEAD_MS);
    await expect(
      check(pauseAdmin({ start: BigInt(latest) }), latest)
    ).resolves.toMatchObject({ kind: "ok" });
    await expect(
      check(pauseAdmin({ start: BigInt(latest + 1) }), latest + 1)
    ).resolves.toEqual({ kind: "startLate", resultAt: null });
    // Even for a decision that couldn't be paused anyway.
    gateway({ decision: chainDecision({ status: "draft" }) });
    await expect(
      check(pauseAdmin({ start: BigInt(latest + 1) }), latest + 1)
    ).resolves.toMatchObject({ kind: "startLate" });
  });

  it.each([
    ["no such pause", [chainPause({ pauseId: 3 })]],
    ["a removed pause", [chainPause({ status: "removed" })]],
    ["a pause that ended", [chainPause({ end: NOW - 1 })]],
    ["a pause that ends now", [chainPause({ end: NOW })]],
  ])("refuses a resume of %s", async (_name, pauses) => {
    gateway({ pauses });
    await expect(check(resumeAdmin())).resolves.toEqual({
      kind: "notPaused",
      resultAt: null,
    });
  });

  it("refuses a resume of a pause at another version, or while a result is counted", async () => {
    gateway({ pauses: [chainPause({ version: 2 })] });
    await expect(check(resumeAdmin())).resolves.toMatchObject({
      kind: "changed",
    });
    gateway({ pauses: [chainPause()], decision: chainDecision({ due: true }) });
    await expect(check(resumeAdmin())).resolves.toMatchObject({
      kind: "counting",
    });
  });

  it("refuses a resume still valid within a minute of a published decision's next result", async () => {
    gateway({ pauses: [chainPause()] });
    const latest = NEXT_RESULT - DECISION_RESULT_MARGIN_MS;
    await expect(check(resumeAdmin(), latest)).resolves.toMatchObject({
      kind: "ok",
    });
    await expect(check(resumeAdmin(), latest + 1)).resolves.toEqual({
      kind: "late",
      resultAt: NEXT_RESULT,
    });
    // An ended decision has no result time to wait for.
    gateway({
      pauses: [chainPause()],
      decision: chainDecision({ status: "ended" }),
    });
    await expect(check(resumeAdmin(), latest + 1)).resolves.toMatchObject({
      kind: "ok",
      action: "resume",
    });
  });

  it("counts time spent reading the gateway against the remaining resume window", async () => {
    const latest = NOW + DECISION_RESUME_MIN_WINDOW_MS;
    const nextResultTime = latest + DECISION_RESULT_MARGIN_MS;
    gateway({
      pauses: [chainPause()],
      decision: chainDecision({ nextResultTime }),
    });
    const pending = check(resumeAdmin(), latest);
    jest.spyOn(Date, "now").mockReturnValue(NOW + 1);
    await expect(pending).resolves.toEqual({
      kind: "resumeSoon",
      resultAt: nextResultTime,
    });
  });

  it("refuses a resume with less than a minute left before it must expire, and names the result time", async () => {
    const soon =
      NOW + DECISION_RESULT_MARGIN_MS + DECISION_RESUME_MIN_WINDOW_MS - 1;
    gateway({
      pauses: [chainPause()],
      decision: chainDecision({ nextResultTime: soon }),
    });
    await expect(
      check(resumeAdmin(), soon - DECISION_RESULT_MARGIN_MS)
    ).resolves.toEqual({ kind: "resumeSoon", resultAt: soon });
    gateway({
      pauses: [chainPause()],
      decision: chainDecision({ nextResultTime: soon + 1 }),
    });
    await expect(
      check(resumeAdmin(), soon + 1 - DECISION_RESULT_MARGIN_MS)
    ).resolves.toMatchObject({ kind: "ok" });
  });

  it("offers a manager the archive of a draft, and only the controller a published one", async () => {
    gateway({ decision: chainDecision({ status: "draft" }) });
    await expect(check(archiveAdmin())).resolves.toEqual({
      kind: "ok",
      action: "archive",
      status: "draft",
    });
    gateway();
    await expect(check(archiveAdmin())).resolves.toEqual({
      kind: "notController",
      resultAt: null,
    });
    gateway({
      controller: SIGNER,
      decision: chainDecision({ status: "ended" }),
    });
    await expect(check(archiveAdmin())).resolves.toMatchObject({
      kind: "ok",
      status: "ended",
    });
    // An archive reads no pauses, and is taken while a result is counted.
    gateway({
      controller: SIGNER,
      pauses: null,
      decision: chainDecision({ due: true }),
    });
    await expect(check(archiveAdmin())).resolves.toMatchObject({ kind: "ok" });
  });

  it.each([
    ["an archived decision", { status: "archived" }, "archived"],
    ["another settings version", { configVersion: 3 }, "changed"],
    ["the wave's designated decision", { designation: 1 }, "designated"],
  ])("refuses the archive of %s", async (_name, over, kind) => {
    gateway({ controller: SIGNER, decision: chainDecision(over) });
    await expect(check(archiveAdmin())).resolves.toEqual({
      kind,
      resultAt: null,
    });
  });

  it.each([
    ["the decision can't be read", { decision: null }],
    ["the pauses can't be read", { pauses: null }],
    ["the rights can't be read", { isManager: null }],
    ["the decision is malformed", { decision: chainDecision({ due: "no" }) }],
    [
      "a pause is malformed",
      { pauses: [{ ...chainPause(), start: "soon" } as unknown as ChainPause] },
    ],
  ])("offers nothing when %s", async (_name, world) => {
    gateway(world as World);
    await expect(check(pauseAdmin())).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("offers nothing without a gateway", async () => {
    setTestPublicEnv({});
    gateway();
    await expect(check(archiveAdmin())).resolves.toEqual({
      kind: "unavailable",
    });
  });
});

describe("the page's decision rules match the decision page's", () => {
  const asChain = (over: Record_ = {}): ChainDecision =>
    chainDecision(over) as unknown as ChainDecision;
  const decisions: Record_[] = [
    {},
    { counted: false },
    { counted: true, kind: "approve" },
    { config: { firstResult: "0" } },
    { kind: "approve" },
    { status: "draft" },
    { status: "ended" },
    { nextResultTime: NOW + PAUSE_LEAD_MS + RESULT_MARGIN_MS - 1 },
    { nextResultTime: NOW + PAUSE_LEAD_MS + RESULT_MARGIN_MS },
    { nextResultTime: NOW + 120_000 },
    { nextResultTime: NOW + 120_000 - 1 },
  ];

  it("uses the same margin and pause count", () => {
    expect(DECISION_RESULT_MARGIN_MS).toBe(RESULT_MARGIN_MS);
    expect(DECISION_MAX_LIVE_PAUSES).toBe(MAX_LIVE_PAUSES);
    expect(DECISION_PAUSE_LEAD_MS).toBe(PAUSE_LEAD_MS);
    expect(DECISION_RESUME_MIN_WINDOW_MS).toBe(RESUME_MIN_WINDOW_MS);
  });

  it.each(decisions.map((over) => [JSON.stringify(over), over] as const))(
    "counts and times %s as the decision page does",
    (_name, over) => {
      const page = decisionOf(chainDecision(over));
      if (page === null) throw new Error("not read");
      expect(isCounted(page)).toBe(isCountedDecision(asChain(over)));
    }
  );

  it.each(decisions.map((over) => [JSON.stringify(over), over] as const))(
    "refuses a pause drafted now for %s exactly when the decision page waits",
    async (_name, over) => {
      gateway({ decision: chainDecision({ ...over, status: "published" }) });
      const decision = asChain({ ...over, status: "published" });
      const result = await check(pauseAdmin());
      const waits = pauseWaitsFor(decision, NOW) !== null;
      if (!isCountedDecision(decision)) {
        expect(result.kind).toBe("notPausable");
      } else {
        expect(result.kind === "resultSoon").toBe(waits);
      }
    }
  );

  it.each(decisions.map((over) => [JSON.stringify(over), over] as const))(
    "takes the expiry the decision page drafts a resume with for %s",
    async (_name, over) => {
      gateway({ pauses: [chainPause()], decision: chainDecision(over) });
      const drafted = resumeExpiresAt(asChain(over), NOW);
      // The decision page drafts no resume while it waits.
      if (drafted === null || resumeWaitsFor(asChain(over), NOW) !== null) {
        return;
      }
      await expect(check(resumeAdmin(), drafted)).resolves.toMatchObject({
        kind: "ok",
      });
      await expect(check(resumeAdmin(), drafted + 1)).resolves.toMatchObject({
        kind: "late",
      });
    }
  );

  it.each(decisions.map((over) => [JSON.stringify(over), over] as const))(
    "refuses a resume for %s exactly when the decision page waits",
    async (_name, over) => {
      gateway({ pauses: [chainPause()], decision: chainDecision(over) });
      // The gateway's own hour when the decision page gives no expiry.
      const drafted = resumeExpiresAt(asChain(over), NOW) ?? NOW + 3_600_000;
      const waits = resumeWaitsFor(asChain(over), NOW);
      await expect(check(resumeAdmin(), drafted)).resolves.toEqual(
        waits === null
          ? expect.objectContaining({ kind: "ok" })
          : { kind: "resumeSoon", resultAt: waits }
      );
    }
  );

  it("picks the pause to resume as the decision page does", () => {
    const sets: ChainPause[][] = [
      [],
      [chainPause()],
      [chainPause({ end: NOW })],
      [chainPause({ status: "removed" })],
      [chainPause({ start: NOW })],
      [chainPause(), chainPause({ pauseId: 3, start: NOW + 600_000 })],
      [
        chainPause({ start: NOW - 120_000 }),
        chainPause({ pauseId: 3, start: NOW - 60_000 }),
      ],
      [
        chainPause({ start: NOW + 600_000 }),
        chainPause({ pauseId: 3, start: NOW + 300_000 }),
      ],
      [
        chainPause({ start: NOW - 120_000, end: NOW + 60_000 }),
        chainPause({ pauseId: 3, start: NOW - 60_000, end: NOW }),
      ],
    ];
    for (const pauses of sets) {
      const page = pausesOf({ pauses });
      if (page === null) throw new Error("not read");
      expect(pauseToResumeAt(page, NOW)?.pauseId ?? null).toBe(
        pauseToResume(pauses, NOW)?.pauseId ?? null
      );
    }
  });

  it("blocks a pause for the same pause sets", () => {
    const sets: ChainPause[][] = [
      [],
      [chainPause()],
      [chainPause({ end: NOW - 1 })],
      [chainPause({ end: NOW })],
      [chainPause({ status: "removed" })],
      [chainPause({ start: NOW + 1, end: NOW + 60_000 })],
      Array.from({ length: MAX_LIVE_PAUSES }, (_, i) =>
        chainPause({ pauseId: i + 1, end: NOW + 60_000 })
      ),
      Array.from({ length: MAX_LIVE_PAUSES }, (_, i) =>
        chainPause({ pauseId: i + 1, end: i === 0 ? NOW : NOW + 60_000 })
      ),
    ];
    const named = { open: "paused", limit: "pauseLimit" } as const;
    for (const pauses of sets) {
      const page = pausesOf({ pauses });
      if (page === null) throw new Error("not read");
      const site = pauseBlocked(pauses, NOW);
      expect(pauseBlockedAt(page, NOW)).toBe(
        site === null ? null : named[site]
      );
    }
  });
});
