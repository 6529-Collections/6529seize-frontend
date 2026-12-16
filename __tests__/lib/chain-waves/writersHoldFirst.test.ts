import type { Hex } from "viem";
import type { Config } from "wagmi";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import {
  archiveChainDecision,
  pauseChainDecision,
  resumeChainDecision,
} from "@/lib/chain-waves/decisionAdminWriters";
import {
  openChainDecision,
  writeChainDecision,
} from "@/lib/chain-waves/decisionWriters";
import {
  writeChainEntry,
  writeChainEntryEdit,
  writeChainWithdrawal,
} from "@/lib/chain-waves/entryWriters";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import {
  writeChainGroupCreate,
  writeChainGroupReplace,
} from "@/lib/chain-waves/groupWriters";
import { disqualifyChainEntry } from "@/lib/chain-waves/moderationWriters";
import { writeChainPollCreate } from "@/lib/chain-waves/pollWriters";
import { countChainResult } from "@/lib/chain-waves/settlementWriter";
import { createChainWave } from "@/lib/chain-waves/waveCreateWriters";
import {
  writeChainWaveGroup,
  writeChainWaveSettings,
} from "@/lib/chain-waves/waveSettings";
import {
  writeChainPollBallot,
  writeChainVote,
  writeChainWaveRating,
} from "@/lib/chain-waves/writers";

// A gateway whose readiness says "not ready", and whose every other method
// records its call and fails: a writer held first calls none of them.
jest.mock("@/lib/chain-identity/gateway", () => {
  const calls: string[] = [];
  const gatewayOf = (name: string, readiness: unknown) =>
    new Proxy({} as Record<string, unknown>, {
      get: (_target, key) => {
        if (typeof key !== "string" || key === "then") {
          return undefined;
        }
        if (key === "getReadiness" && readiness !== undefined) {
          return async () => readiness;
        }
        return async () => {
          calls.push(`${name}.${key}`);
          throw new Error(`${name}.${key} was read`);
        };
      },
    });
  return {
    ...jest.requireActual("@/lib/chain-identity/gateway"),
    mockCalls: calls,
    mockGatewayOf: gatewayOf,
    chainGateway: gatewayOf("chainGateway", {
      ready: false,
      notReady: "the head is more than 15 slots behind",
    }),
  };
});
jest.mock("@/lib/chain-waves/gateway", () => ({
  ...jest.requireActual("@/lib/chain-waves/gateway"),
  wavesGateway: jest
    .requireMock("@/lib/chain-identity/gateway")
    .mockGatewayOf("wavesGateway", undefined),
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(),
}));
// Edits as they will run once a validator release takes them.
jest.mock("@/lib/chain-waves/entryEditRelease", () => ({
  SUBMISSION_EDIT_ON_CHAIN: true,
}));

const { mockCalls } = jest.requireMock("@/lib/chain-identity/gateway") as {
  mockCalls: string[];
};
const fetchMock = globalThis.fetch as jest.Mock;
const config = {} as Config;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const WAVE_UUID = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const ENTRY: Hex = `0x${"e0".repeat(32)}`;
const consent = jest.fn();
const request = {
  wave_id: WAVE_UUID,
  parts: [{ content: "Hello", media: [] }],
} as never;
// A group the 6529 Network can hold, so only the hold refuses it.
const groupPayload: ApiCreateGroup = {
  name: "Garden people",
  group: {
    tdh: {
      min: 1000,
      max: null,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    },
    rep: {
      min: null,
      max: null,
      category: null,
      user_identity: null,
      direction: ApiGroupFilterDirection.Received,
    },
    cic: {
      min: null,
      max: null,
      user_identity: null,
      direction: ApiGroupFilterDirection.Received,
    },
    level: { min: null, max: null },
    owns_nfts: [],
    identity_addresses: null,
    excluded_identity_addresses: null,
  },
};
const on6529io = {
  legacyId: null,
  readGroup: null,
  postGroup: null,
  adminGroup: null,
};

beforeEach(() => {
  mockCalls.length = 0;
  fetchMock.mockReset();
  consent.mockReset();
  (runOperation as jest.Mock).mockReset();
});

describe("each waves writer while the gateway catches up", () => {
  it.each([
    [
      "a vote",
      () => writeChainVote(config, WALLET, { dropId: "drop-1", amount: 5n }),
    ],
    [
      "a poll ballot",
      () =>
        writeChainPollBallot(config, WALLET, {
          pollId: "poll-1",
          optionNumbers: [1],
        }),
    ],
    [
      "a wave rating",
      () =>
        writeChainWaveRating(config, WALLET, {
          waveId: WAVE_UUID,
          category: "Art",
          value: 10n,
        }),
    ],
    [
      "an entry",
      () =>
        writeChainEntry(config, WALLET, {
          request,
          competitionId: null,
          consent,
        }),
    ],
    [
      "a withdrawal",
      () => writeChainWithdrawal(config, WALLET, { dropId: "drop-1" }),
    ],
    [
      "an edit",
      () =>
        writeChainEntryEdit(config, WALLET, {
          dropId: ENTRY,
          openedOn: ENTRY,
          request,
          consent,
        }),
    ],
    [
      "a decision",
      () =>
        writeChainDecision(config, WALLET, {
          waveId: WAVE_UUID,
          scope: WAVE_UUID,
          draft: {} as never,
        }),
    ],
    [
      "opening a decision",
      () =>
        openChainDecision(config, WALLET, {
          decisionId: DECISION,
          scope: WAVE_UUID,
        }),
    ],
    [
      "a pause",
      () =>
        pauseChainDecision(config, WALLET, {
          decisionId: DECISION,
          scope: WAVE_UUID,
        }),
    ],
    [
      "a resume",
      () =>
        resumeChainDecision(config, WALLET, {
          decisionId: DECISION,
          scope: WAVE_UUID,
        }),
    ],
    [
      "an archive",
      () =>
        archiveChainDecision(config, WALLET, {
          decisionId: DECISION,
          scope: WAVE_UUID,
        }),
    ],
    [
      "a disqualification",
      () =>
        disqualifyChainEntry(config, WALLET, {
          dropId: "drop-1",
          reason: "Not the brief",
        }),
    ],
    [
      "a poll",
      () =>
        writeChainPollCreate(config, WALLET, {
          waveId: WAVE_UUID,
          scope: WAVE_UUID,
          question: "Which one?",
          options: ["Red", "Blue"],
          multichoice: false,
          anonymous: false,
          onlyPosters: false,
          closeTime: Date.now() + 3_600_000,
        }),
    ],
    [
      "a count of a result",
      () =>
        countChainResult(config, WALLET, {
          decisionId: DECISION,
          scope: WAVE_UUID,
        }),
    ],
    [
      "a settings change",
      () =>
        writeChainWaveSettings(config, WALLET, {
          waveId: WAVE_UUID,
          edit: {} as never,
          on6529io,
        }),
    ],
    [
      "a group change",
      () =>
        writeChainWaveGroup(config, WALLET, {
          waveId: WAVE_UUID,
          roles: ["read"],
          groupId: null,
          on6529io,
        }),
    ],
    [
      "a new group",
      () => writeChainGroupCreate(config, WALLET, { payload: groupPayload }),
    ],
    [
      "a group's change in place",
      () =>
        writeChainGroupReplace(config, WALLET, {
          payload: groupPayload,
          groupId: "garden-admins-4sQ1h7vXyB3mN8pK2rT5wZ",
        }),
    ],
    [
      "a new subwave",
      () =>
        createChainWave(config, WALLET, {
          name: "Card talk",
          content: async () => ({
            picture: null,
            description: { parts: [{ content: "Hello", media: [] }] },
          }),
          chatEnabled: true,
          linksDisabled: false,
          adminDropDeletionEnabled: false,
          metadata: null,
          parentWaveId: WAVE_UUID,
          groups: { read: WAVE_UUID, post: WAVE_UUID, admin: WAVE_UUID },
        }),
    ],
  ])(
    "refuses %s before any read, consent, upload or signature",
    async (_write, write) => {
      const held = write() as Promise<unknown>;

      await expect(held).rejects.toBeInstanceOf(ChainOperationError);
      await expect(held).rejects.toMatchObject({ reason: "not_ready" });
      expect(mockCalls).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(consent).not.toHaveBeenCalled();
      expect(runOperation).not.toHaveBeenCalled();
    }
  );
});

describe("an entry or edit the composer had already signed", () => {
  const signedRequest = { ...(request as object), signature: "0xabc" } as never;

  it.each([
    [
      "an entry",
      () =>
        writeChainEntry(config, WALLET, {
          request: signedRequest,
          competitionId: null,
          consent,
        }),
    ],
    [
      "an edit",
      () =>
        writeChainEntryEdit(config, WALLET, {
          dropId: ENTRY,
          openedOn: ENTRY,
          request: signedRequest,
          consent,
        }),
    ],
  ])(
    "holds %s and says nothing was sent, since the drop is signed",
    async (_write, write) => {
      const held = write() as Promise<unknown>;

      await expect(held).rejects.toMatchObject({
        reason: "not_ready",
        message:
          "The 6529 Network connection is catching up, so nothing was sent.",
        values: { held: "before_send" },
      });
      expect(mockCalls).toEqual([]);
      expect(consent).not.toHaveBeenCalled();
      expect(runOperation).not.toHaveBeenCalled();
    }
  );

  it("says nothing was signed for an entry with no signature", async () => {
    await expect(
      writeChainEntry(config, WALLET, {
        request,
        competitionId: null,
        consent,
      })
    ).rejects.toMatchObject({
      message:
        "The 6529 Network connection is catching up, so nothing was signed.",
      values: {},
    });
  });
});
