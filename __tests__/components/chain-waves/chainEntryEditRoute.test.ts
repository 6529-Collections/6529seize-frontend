import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { fetchChainRuleVersion } from "@/components/chain-identity/chainRuleVersion";
import { chainEntryEditRoute } from "@/components/chain-waves/chainEntryEditRoute";
import * as localeDictionaries from "@/i18n/localeDictionaries";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { wavesGateway } from "@/lib/chain-waves/gateway";

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  fetchChainRuleVersion: jest.fn(),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getState: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getDecision: jest.fn(),
    getEntry: jest.fn(),
  },
}));
// A validator release that runs SUBMISSION_EDIT, unless a test says not.
let mockEditsOnChain = true;
jest.mock("@/lib/chain-waves/entryEditRelease", () => ({
  get SUBMISSION_EDIT_ON_CHAIN() {
    return mockEditsOnChain;
  },
}));
beforeEach(() => {
  mockEditsOnChain = true;
});

const WALLET = "0x00000000000000000000000000000000000000aa";
const AUTHOR: Hex = `0x${"a7".repeat(32)}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const E: Hex = `0x${"e0".repeat(32)}`;
const E1: Hex = `0x${"e1".repeat(32)}`;
const CREATED_MS = 1_796_400_000_000;

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const getState = chainGateway.getState as jest.Mock;
const ruleVersion = fetchChainRuleVersion as jest.Mock;

const entry = (id: Hex, overrides: Record<string, unknown> = {}) =>
  ({
    entryId: id,
    legacyId: null,
    decisionId: DECISION,
    author: AUTHOR,
    version: 1,
    status: "active",
    total: "0",
    origin: "native",
    createdMs: CREATED_MS,
    ...overrides,
  }) as never;

const onChain = (
  entries: Record<string, unknown>,
  editedTo: Record<string, Hex> = {}
) => {
  gateway.getEntry.mockImplementation(
    async (id: Hex) => (entries[id.toLowerCase()] ?? null) as never
  );
  getState.mockImplementation(async (key: Hex) => {
    const next = editedTo[`0x${key.slice(6)}`];
    return {
      key,
      value: next ? "0x01" : null,
      valueFields: next ? { next } : null,
    };
  });
};

const route = (dropId: string) =>
  chainEntryEditRoute(new QueryClient(), dropId, WALLET);

let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  clock = jest.spyOn(Date, "now").mockImplementation(() => CREATED_MS + 60_000);
  ruleVersion.mockResolvedValue(17);
  (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue({
    principalId: AUTHOR,
  });
  gateway.getDecision.mockResolvedValue({
    decisionId: DECISION,
    status: "published",
    due: false,
    config: { participationStart: "0", participationEnd: "0" },
  } as never);
});

afterEach(() => {
  clock.mockRestore();
});

describe("chainEntryEditRoute", () => {
  it("sends a native entry its author may edit to the chain", async () => {
    onChain({ [E]: entry(E) });

    await expect(route(E)).resolves.toBe("chain");
  });

  it("checks an edited entry's latest version, which its drop now shows", async () => {
    onChain(
      {
        [E]: entry(E, { status: "edited", version: 2 }),
        [E1]: entry(E1),
      },
      { [E]: E1 }
    );

    await expect(route(E)).resolves.toBe("chain");
    expect(gateway.getEntry).toHaveBeenCalledWith(E1, undefined);
  });

  it("leaves an entry brought over from 6529.io off the chain's edit", async () => {
    onChain({ [E]: entry(E, { origin: "imported" }) });

    await expect(route(E)).resolves.toBe("imported");
    expect(gateway.getDecision).not.toHaveBeenCalled();
  });

  it("says the 6529 Network couldn't be read when its rule version read fails, and to try again", async () => {
    onChain({ [E]: entry(E) });
    ruleVersion.mockResolvedValue(null);

    const error = await route(E).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ChainOperationError);
    expect(error).toMatchObject({
      reason: "rejected",
      resultName: null,
      message:
        "The 6529 Network couldn't be read just now. Nothing was signed. Try again.",
    });
  });

  it("localizes a failed rule read while retaining the abort signal and refusal type", async () => {
    onChain({ [E]: entry(E) });
    ruleVersion.mockResolvedValue(null);
    const message =
      "Impossible de lire le réseau 6529. Rien n’a été signé. Réessayez.";
    const dictionary = jest
      .spyOn(localeDictionaries, "getLocaleDictionary")
      .mockReturnValue({
        "chainIdentity.waves.entryEdit.networkUnread": message,
      });
    const { signal } = new AbortController();
    try {
      await expect(
        chainEntryEditRoute(new QueryClient(), E, WALLET, signal, "fr-FR")
      ).rejects.toMatchObject({
        reason: "rejected",
        resultName: null,
        message,
      });
      expect(gateway.getDecision).toHaveBeenCalledWith(DECISION, signal);
      expect(chainGateway.getIdentityByWallet).toHaveBeenCalledWith(
        WALLET,
        signal
      );
    } finally {
      dictionary.mockRestore();
    }
  });

  it("says the 6529 Network doesn't take edits yet at a rule version before 17", async () => {
    onChain({ [E]: entry(E) });
    ruleVersion.mockResolvedValue(16);

    await expect(route(E)).rejects.toMatchObject({
      reason: "rejected",
      resultName: "UNKNOWN_VERSION",
      message:
        "The 6529 Network doesn't take entry edits yet. Try again once it does.",
    });
  });

  it("says the 6529 Network doesn't take edits yet at rule version 17 until a validator release runs them", async () => {
    onChain({ [E]: entry(E) });
    mockEditsOnChain = false;

    await expect(route(E)).rejects.toMatchObject({
      reason: "rejected",
      resultName: "UNKNOWN_VERSION",
      message:
        "The 6529 Network doesn't take entry edits yet. Try again once it does.",
    });
  });

  it("names the chain's refusal once the 15 minutes are over", async () => {
    onChain({ [E]: entry(E) });
    clock.mockImplementation(() => CREATED_MS + 900_000);

    const error = await route(E).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ChainOperationError);
    expect(error).toMatchObject({
      reason: "rejected",
      resultName: "EDIT_WINDOW_CLOSED",
      message:
        "The 15 minutes to edit this entry are over, so it can't be edited any more.",
    });
  });

  it("says a decision near its result time is about to count it, and one due is counting it", async () => {
    onChain({ [E]: entry(E) });
    const counted = (extra: Record<string, unknown>) =>
      gateway.getDecision.mockResolvedValue({
        decisionId: DECISION,
        status: "published",
        due: false,
        kind: "rank",
        nextResultTime: CREATED_MS + 90_000,
        config: {
          participationStart: "0",
          participationEnd: "0",
          firstResult: "1",
        },
        ...extra,
      } as never);

    counted({});
    await expect(route(E)).rejects.toMatchObject({
      resultName: "RESULT_PENDING",
      message:
        "This decision is about to count its result, so its entries can't be edited now. Try again in a few minutes.",
    });

    counted({ due: true });
    await expect(route(E)).rejects.toMatchObject({
      resultName: "RESULT_PENDING",
      message:
        "This decision's result hasn't been counted yet, so this can't change until it is.",
    });
  });
});
