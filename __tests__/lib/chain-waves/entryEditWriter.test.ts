import { bytesToString, type Hex } from "viem";
import type { Config } from "wagmi";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import { usableSessionKey } from "@/lib/chain-identity/session";
import { sessionSigner, walletSigner } from "@/lib/chain-identity/signers";
import { createdEntryId } from "@/lib/chain-waves/entryOps";
import {
  EDIT_IN_DESKTOP,
  writeChainEntryEdit,
} from "@/lib/chain-waves/entryWriters";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { VOTER, WALLET } from "./wavesDraftFixture";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    uploadDoc: jest.fn(),
    getState: jest.fn(),
  },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getDecision: jest.fn(),
    getEntry: jest.fn(),
    getWave: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followInBlock: jest.fn(),
}));
jest.mock("@/lib/chain-identity/session", () => ({
  ...jest.requireActual("@/lib/chain-identity/session"),
  usableSessionKey: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(() => ({ keyType: 1, sign: jest.fn() })),
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
}));

const config = {} as Config;
const TX: Hex = `0x${"7e".repeat(32)}`;
const WAVE_UUID = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const WAVE: Hex = `0x${"a1".repeat(32)}`;
// e, then e' and e'' that edits made: chain ids, as a native entry's drop
// on 6529.io is named.
const E: Hex = `0x${"e0".repeat(32)}`;
const E1: Hex = `0x${"e1".repeat(32)}`;
const E2: Hex = `0x${"e2".repeat(32)}`;
const OTHER: Hex = `0x${"22".repeat(32)}`;
const CREATED_MS = 1_796_400_000_000;
const WINDOW_END = CREATED_MS + 900_000;

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const gatewayGet = chainGatewayGet as jest.Mock;
const getState = chainGateway.getState as jest.Mock;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const uploadDoc = chainGateway.uploadDoc as jest.Mock;
const run = runOperation as jest.Mock;
const sessionKey = usableSessionKey as jest.Mock;

const entry = (id: Hex, overrides: Record<string, unknown> = {}) =>
  ({
    entryId: id,
    legacyId: null,
    decisionId: DECISION,
    author: VOTER,
    version: 2,
    status: "active",
    total: "0",
    origin: "native",
    createdMs: CREATED_MS,
    ...overrides,
  }) as never;

/** The chain's entries and EntryEditedTo records (family 0x0617). */
const onChain = (
  entries: Record<string, unknown>,
  editedTo: Record<string, Hex> = {}
) => {
  gateway.getEntry.mockImplementation(
    async (id: Hex) => (entries[id.toLowerCase()] ?? null) as never
  );
  getState.mockImplementation(async (key: Hex) => {
    const entryId = `0x${key.slice(6)}`;
    const next = editedTo[entryId];
    return {
      key,
      value: next ? "0x01" : null,
      valueFields: next ? { next } : null,
    };
  });
};

const request = (): ApiCreateDropRequest => ({
  wave_id: WAVE_UUID,
  drop_type: ApiDropType.Participatory,
  title: "New title",
  parts: [{ content: "Hello", media: [] }],
  referenced_nfts: [],
  mentioned_users: [],
  metadata: [],
  signature: null,
});

/** An edit from a form filled from `openedOn`, by default the drop's first version. */
const edit = (
  dropId: Hex = E,
  extra: { inDesktop?: boolean; openedOn?: Hex } = {}
) =>
  writeChainEntryEdit(config, WALLET, {
    dropId,
    openedOn: dropId,
    request: request(),
    consent: jest.fn().mockResolvedValue(null),
    ...extra,
  });

const lastRequest = () => run.mock.calls.at(-1)?.[0];

const refusalOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ChainOperationError);
  return error as ChainOperationError;
};

// The signer the edit gave the chain, the wallet's own signer inside it,
// and a draft back from the gateway that expires at `expiresAt`.
const lastSigner = () => run.mock.calls.at(-1)?.[2];
const walletSign = () =>
  (walletSigner as jest.Mock).mock.results.at(-1)?.value.sign as jest.Mock;
const draftUntil = (expiresAt: number) => ({
  txId: TX,
  typedData: { message: { header: { expiresAt } } },
});

/** A counted decision whose next result is at `nextResultTime`. */
const countedAt = (nextResultTime: number) =>
  gateway.getDecision.mockResolvedValue({
    decisionId: DECISION,
    waveId: WAVE,
    configVersion: 3,
    status: "published",
    due: false,
    kind: "rank",
    nextResultTime,
    config: {
      participationStart: "0",
      participationEnd: "0",
      firstResult: "1",
    },
  } as never);

let now = CREATED_MS + 60_000;
let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  now = CREATED_MS + 60_000;
  clock = jest.spyOn(Date, "now").mockImplementation(() => now);
  gatewayGet.mockImplementation(async (path: string) => {
    throw new Error(`unexpected read ${path}`);
  });
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  sessionKey.mockResolvedValue({ keyId: "0x01" });
  uploadDoc.mockResolvedValue({});
  run.mockResolvedValue({ draft: { txId: TX } });
  gateway.getDecision.mockResolvedValue({
    decisionId: DECISION,
    waveId: WAVE,
    configVersion: 3,
    status: "published",
    due: false,
    config: { participationStart: "0", participationEnd: "0" },
  } as never);
  onChain({ [E]: entry(E) });
});

afterEach(() => {
  clock.mockRestore();
});

describe("writeChainEntryEdit", () => {
  it("has the wallet sign SUBMISSION_EDIT for the entry, its expiresAt at the window's end", async () => {
    const receipt = await edit();

    // A native entry's drop is named by its chain id (ids.ts chainIdOf).
    expect(gateway.getEntry).toHaveBeenCalledWith(E, undefined);
    expect(uploadDoc).toHaveBeenCalledTimes(1);
    const sent = lastRequest();
    expect(sent).toMatchObject({
      opType: "SUBMISSION_EDIT",
      principal: VOTER,
      keyType: 1,
      signer: WALLET,
      expiresAt: WINDOW_END,
    });
    expect(sent.body.entryId).toBe(E);
    expect(sent.body.expectedVersion).toBe(2);
    expect(sent.body.manifestHash).toBe(receipt.manifestHash);
    expect(sent.body.contentCid).toBe(receipt.contentCid);
    expect(run.mock.calls.at(-1)?.[1]).toBe("SubmissionEdit");
    expect(run.mock.calls.at(-1)?.[4]).toBe("included");
    expect(receipt).toMatchObject({
      txId: TX,
      entryId: createdEntryId(TX),
      replacedEntryId: E,
    });
  });

  it("expires at a counted decision's next result time when that comes first, and signs nothing within a minute of it", async () => {
    // Counted decisions refuse an edit from their result time on.
    const counted = (nextResultTime: number) =>
      gateway.getDecision.mockResolvedValue({
        decisionId: DECISION,
        waveId: WAVE,
        configVersion: 3,
        status: "published",
        due: false,
        kind: "rank",
        nextResultTime,
        config: {
          participationStart: "0",
          participationEnd: "0",
          firstResult: "1",
        },
      } as never);
    const resultAt = now + 300_000;
    counted(resultAt);
    await edit();
    expect(lastRequest().expiresAt).toBe(resultAt);

    run.mockClear();
    counted(now + 60_000);
    const refusal = await refusalOf(edit());
    expect(refusal.resultName).toBe("RESULT_PENDING");
    expect(run).not.toHaveBeenCalled();
  });

  it("asks for no consent to an edit within a minute of a counted decision's result time", async () => {
    gateway.getDecision.mockResolvedValue({
      decisionId: DECISION,
      waveId: WAVE,
      configVersion: 3,
      status: "published",
      due: false,
      kind: "rank",
      nextResultTime: now + 30_000,
      config: {
        participationStart: "0",
        participationEnd: "0",
        firstResult: "1",
      },
    } as never);
    const consent = jest.fn().mockResolvedValue(null);
    const refusal = await refusalOf(
      writeChainEntryEdit(config, WALLET, {
        dropId: E,
        openedOn: E,
        request: request(),
        consent,
      })
    );
    expect(refusal.resultName).toBe("RESULT_PENDING");
    expect(consent).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("signs nothing when the decision stops taking entries while the author consents", async () => {
    gateway.getDecision.mockResolvedValue({
      decisionId: DECISION,
      waveId: WAVE,
      configVersion: 3,
      status: "published",
      due: false,
      config: {
        participationStart: "0",
        participationEnd: String(now + 10_000),
      },
    } as never);
    // The period ends while the author is at the consent step.
    const consent = jest.fn(async () => {
      now += 20_000;
      return null;
    });
    const refusal = await refusalOf(
      writeChainEntryEdit(config, WALLET, {
        dropId: E,
        openedOn: E,
        request: request(),
        consent,
      })
    );
    expect(consent).toHaveBeenCalled();
    expect(refusal.message).toBe(
      "This decision isn't taking entries right now, so its entries can't be edited."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("stores a manifest whose media are the request's as they stand", async () => {
    const media = [
      {
        url: "https://example.org/kept.png",
        mime_type: "image/png",
        media_upload_id: "upload-1",
      },
    ];
    await writeChainEntryEdit(config, WALLET, {
      dropId: E,
      openedOn: E,
      request: { ...request(), parts: [{ content: "Hello", media }] },
      consent: jest.fn().mockResolvedValue(null),
    });
    const stored = JSON.parse(
      bytesToString(uploadDoc.mock.calls.at(-1)?.[0] as Uint8Array)
    );
    expect(stored.title).toBe("New title");
    expect(stored.parts[0].media).toEqual(media);
  });

  it("never signs with a session key, which the chain refuses for an edit", async () => {
    // A key whose grant even lists the edit's operation: the wallet signs.
    sessionKey.mockResolvedValue({
      keyId: "0x01",
      grantId: "0x02",
      ops: [0x060c],
    });
    await edit();
    expect(sessionSigner).not.toHaveBeenCalled();
    expect(walletSigner).toHaveBeenCalledWith(config, WALLET);
    expect(run.mock.calls.at(-1)?.[2].keyType).toBe(1);
    expect(sessionKey).not.toHaveBeenCalled();
  });

  it("a second edit from the same drop signs for the latest version, not the first", async () => {
    // e was edited to e', and e' to e''; the drop keeps e's id.
    onChain(
      {
        [E]: entry(E, { status: "edited", version: 3 }),
        [E1]: entry(E1, { status: "edited", version: 1 }),
        [E2]: entry(E2, { version: 1 }),
      },
      { [E]: E1, [E1]: E2 }
    );
    // The form was filled from e'', the latest version.
    const receipt = await edit(E, { openedOn: E2 });
    expect(getState).toHaveBeenCalledWith(`0x0617${E.slice(2)}`, undefined);
    expect(getState).toHaveBeenCalledWith(`0x0617${E1.slice(2)}`, undefined);
    expect(lastRequest().body.entryId).toBe(E2);
    expect(lastRequest().body.expectedVersion).toBe(1);
    // e'' carries e's first submission time: the window still counts from it.
    expect(lastRequest().expiresAt).toBe(WINDOW_END);
    expect(receipt.replacedEntryId).toBe(E2);
  });

  it("signs nothing when an edit made elsewhere replaced the version the form was filled from", async () => {
    // The form was filled from e; another device's edit made e' since.
    onChain(
      {
        [E]: entry(E, { status: "edited", version: 3 }),
        [E1]: entry(E1, { version: 1 }),
      },
      { [E]: E1 }
    );
    const refusal = await refusalOf(edit(E, { openedOn: E }));
    expect(refusal.resultName).toBe("STALE_VERSION");
    expect(refusal.message).toBe(
      "This entry changed since you opened it. Nothing was signed. Reload the page to edit its latest version."
    );
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("signs nothing when an edit made elsewhere lands while the author consents", async () => {
    // e is the latest when the edit starts; another device's edit makes e'
    // while this one is at its consent step.
    const consent = jest.fn(async () => {
      onChain(
        {
          [E]: entry(E, { status: "edited", version: 3 }),
          [E1]: entry(E1, { version: 1 }),
        },
        { [E]: E1 }
      );
      return null;
    });
    const refusal = await refusalOf(
      writeChainEntryEdit(config, WALLET, {
        dropId: E,
        openedOn: E,
        request: request(),
        consent,
      })
    );
    expect(consent).toHaveBeenCalled();
    expect(refusal.resultName).toBe("STALE_VERSION");
    expect(run).not.toHaveBeenCalled();
  });

  it("reads the version just before the draft: another edit since moves it", async () => {
    gateway.getEntry
      .mockResolvedValueOnce(entry(E, { version: 2 }))
      .mockResolvedValueOnce(entry(E, { version: 5 }));
    await edit();
    expect(lastRequest().body.expectedVersion).toBe(5);
  });

  it("signs no draft the gateway made to expire after the window's end", async () => {
    await edit();
    const signer = run.mock.calls.at(-1)?.[2];
    const inner = (walletSigner as jest.Mock).mock.results.at(-1)?.value
      .sign as jest.Mock;
    const draft = (expiresAt: number | null) => ({
      txId: TX,
      typedData: { message: { header: { expiresAt } } },
    });
    const late = await refusalOf(signer.sign(draft(WINDOW_END + 1)));
    expect(late.reason).toBe("draft_mismatch");
    expect(late.message).toBe(
      "Something went wrong preparing your edit. Nothing was signed. Try again."
    );
    await refusalOf(signer.sign(draft(null)));
    // Nor one whose expiresAt has already come.
    await refusalOf(signer.sign(draft(now)));
    expect(inner).not.toHaveBeenCalled();
    await signer.sign(draft(WINDOW_END));
    expect(inner).toHaveBeenCalledTimes(1);
  });

  it("reads the latest version again once the draft is back: an edit that landed since opens no wallet", async () => {
    const onStage = jest.fn();
    await writeChainEntryEdit(config, WALLET, {
      dropId: E,
      openedOn: E,
      request: request(),
      consent: jest.fn().mockResolvedValue(null),
      onStage,
    });
    // Another device's edit makes e' while the draft is made. e' is at the
    // version number e was at, so only its id tells them apart.
    onChain(
      {
        [E]: entry(E, { status: "edited", version: 3 }),
        [E1]: entry(E1, { version: 2 }),
      },
      { [E]: E1 }
    );
    const refusal = await refusalOf(lastSigner().sign(draftUntil(WINDOW_END)));
    expect(refusal.resultName).toBe("STALE_VERSION");
    expect(walletSign()).not.toHaveBeenCalled();
    // The stage never said the wallet was asked.
    expect(onStage).not.toHaveBeenCalledWith("wallet");
  });

  it("opens no wallet when the entry's version moved since the draft", async () => {
    await edit();
    onChain({ [E]: entry(E, { version: 5 }) });
    const refusal = await refusalOf(lastSigner().sign(draftUntil(WINDOW_END)));
    expect(refusal.resultName).toBe("STALE_VERSION");
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("checks the edit window again once the draft is back", async () => {
    await edit();
    // The 15 minutes end before the wallet opens.
    now = WINDOW_END;
    const refusal = await refusalOf(lastSigner().sign(draftUntil(WINDOW_END)));
    expect(refusal.resultName).toBe("EDIT_WINDOW_CLOSED");
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("checks again once the draft is back that the decision takes entries, and opens no wallet once it stops", async () => {
    gateway.getDecision.mockResolvedValue({
      decisionId: DECISION,
      waveId: WAVE,
      configVersion: 3,
      status: "published",
      due: false,
      config: {
        participationStart: "0",
        participationEnd: String(now + 10_000),
      },
    } as never);
    await edit();
    // The decision's period ends before the wallet opens, well inside the
    // 15 minutes.
    now += 20_000;
    const refusal = await refusalOf(lastSigner().sign(draftUntil(WINDOW_END)));
    expect(refusal.message).toBe(
      "This decision isn't taking entries right now, so its entries can't be edited."
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("checks the result time again once the draft is back, and opens no wallet within a minute of it", async () => {
    const resultAt = now + 300_000;
    countedAt(resultAt);
    await edit();
    // The wallet would open 50 seconds before the result time.
    now += 250_000;
    const refusal = await refusalOf(lastSigner().sign(draftUntil(resultAt)));
    expect(refusal.resultName).toBe("RESULT_PENDING");
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("asks for no draft when the result time comes within a minute while the author consents", async () => {
    countedAt(now + 300_000);
    // The author takes 250 seconds to consent: 50 are left.
    const consent = jest.fn(async () => {
      now += 250_000;
      return null;
    });
    const refusal = await refusalOf(
      writeChainEntryEdit(config, WALLET, {
        dropId: E,
        openedOn: E,
        request: request(),
        consent,
      })
    );
    expect(consent).toHaveBeenCalled();
    expect(refusal.resultName).toBe("RESULT_PENDING");
    expect(run).not.toHaveBeenCalled();
  });

  it("stops in 6529 Desktop before anything is read or signed", async () => {
    const refusal = await refusalOf(edit(E, { inDesktop: true }));
    expect(refusal.message).toBe(EDIT_IN_DESKTOP);
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(gateway.getEntry).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses what the chain refuses, named as it names them, before any prompt", async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ author: OTHER }, "NOT_AUTHORIZED_FOR_OBJECT"],
      [{ status: "withdrawn" }, "ENTRY_NOT_ACTIVE"],
      [{ origin: "legacy" }, "EDIT_WINDOW_CLOSED"],
      [{ createdMs: undefined }, "EDIT_WINDOW_CLOSED"],
    ];
    for (const [overrides, resultName] of cases) {
      onChain({ [E]: entry(E, overrides) });
      const refusal = await refusalOf(edit());
      expect(refusal.resultName).toBe(resultName);
    }
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("closes at createdMs + 900,000 by the page's clock", async () => {
    now = CREATED_MS + 899_999;
    await edit();
    expect(lastRequest().expiresAt).toBe(WINDOW_END);
    run.mockClear();
    now = CREATED_MS + 900_000;
    const refusal = await refusalOf(edit());
    expect(refusal.resultName).toBe("EDIT_WINDOW_CLOSED");
    expect(run).not.toHaveBeenCalled();
  });
});
