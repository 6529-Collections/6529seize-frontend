import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { VOTER, WALLET } from "@/__tests__/lib/chain-waves/wavesDraftFixture";
import { useChainWaveCreate } from "@/components/waves/create-wave/hooks/useChainWaveCreate";
import { getCreateWaveDropRequest } from "@/components/waves/create-wave/services/createWaveDropRequest";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import { NO_GROUP } from "@/lib/chain-waves/waveCreateOps";
import { forgetPendingWaves } from "@/lib/chain-waves/waveCreateWriters";
import { commonApiFetch } from "@/services/api/common-api";
import type { CreateWaveConfig } from "@/types/waves.types";

/**
 * The form's hook with the real writer: whatever the chain would refuse is
 * refused before the picture or any media is uploaded.
 */

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => false,
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => "0x1111111111111111111111111111111111111111",
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
  chainGateway: {
    getReadiness: jest.fn(async () => ({ ready: true })),
    getIdentityByWallet: jest.fn(),
    readTx: jest.fn(),
    getTx: jest.fn(),
    uploadDoc: jest.fn(),
    getState: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getWave: jest.fn(),
    getWaveRights: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followInBlock: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(() => ({ keyType: 1, sign: jest.fn() })),
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
}));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn(),
}));
jest.mock(
  "@/components/waves/create-wave/services/createWaveDropRequest",
  () => ({
    getCreateWaveDropRequest: jest.fn(),
  })
);
jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));

const TX: Hex = `0x${"c3".repeat(32)}`;
const PARENT: Hex = `0x${"22".repeat(32)}`;
const VIEW_GROUP = "collectors-8XgTj4pyR2Vk1y3wHqM7bN";
const ADMIN_GROUP = "admins-5Fq2wRt8yU3iO9pA1sD4fG";

const groupRead = chainGatewayGet as jest.Mock;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const txRead = chainGateway.readTx as jest.Mock;
const uploadDoc = chainGateway.uploadDoc as jest.Mock;
const run = runOperation as jest.Mock;
const waves = wavesGateway as jest.Mocked<typeof wavesGateway>;
const apiGet = commonApiFetch as jest.Mock;
const describeDrop = getCreateWaveDropRequest as jest.Mock;
const upload = multiPartUpload as jest.Mock;

const drop = {
  title: null,
  parts: [{ content: "A place to talk about the cards", media: [] }],
  referenced_nfts: [],
  mentioned_users: [],
  metadata: [],
  signature: null,
} as never;
const image = new File(["x"], "card-talk.png", { type: "image/png" });
const config = (groups: Partial<Record<string, string | null>> = {}) =>
  ({
    overview: { name: "Card talk", type: "CHAT", image },
    groups: {
      canView: null,
      canDrop: null,
      canVote: null,
      canChat: null,
      admin: null,
      ...groups,
    },
    chat: { enabled: true },
    drops: { adminCanDeleteDrops: false },
    dates: {},
    display: null,
  }) as unknown as CreateWaveConfig;

const wrapper = ({ children }: { children: ReactNode }) => (
  <WagmiContext.Provider value={{} as never}>{children}</WagmiContext.Provider>
);

/** The gateway's groups by chain id; `missing` and `everyone` by 6529.io id. */
const groupsAre = (
  missing: readonly string[] = [],
  everyone: readonly string[] = []
) =>
  groupRead.mockImplementation(async (path: string) => {
    const chainId = path.replace("/v1/groups/", "");
    const by6529io = [VIEW_GROUP, ADMIN_GROUP].find(
      (id) => chainGroupIdOf(id) === chainId
    );
    if (by6529io !== undefined && missing.includes(by6529io)) return null;
    const all = by6529io !== undefined && everyone.includes(by6529io);
    return {
      groupId: chainId,
      version: 1,
      definition: {
        version: 1,
        predicateMode: "all_clauses",
        clauses: all ? [] : [{ kind: "tdh" }],
      },
    };
  });

async function create(
  given: { config?: CreateWaveConfig; parentWaveId?: string | null } = {}
) {
  const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
  let made: unknown;
  await act(async () => {
    made = await result.current.create({
      config: given.config ?? config(),
      drop,
      parentWaveId: given.parentWaveId ?? null,
    });
  });
  return made;
}

const mockParent = (readGroup?: typeof NO_GROUP) =>
  waves.getWave.mockResolvedValue({
    waveId: PARENT,
    legacyId: null,
    version: 2,
    controller: VOTER,
    status: "open",
    policyVersion: 1,
    readGroup,
  } as never);

beforeEach(() => {
  jest.clearAllMocks();
  forgetPendingWaves();
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  uploadDoc.mockResolvedValue({});
  groupsAre();
  describeDrop.mockResolvedValue({
    title: null,
    parts: [{ content: "A place to talk about the cards", media: [] }],
  });
  upload.mockResolvedValue({ url: "https://cdn.example/card-talk.png" });
  apiGet.mockResolvedValue({ id: PARENT, parent_wave: null });
  mockParent(NO_GROUP);
  waves.getWaveRights.mockResolvedValue({
    waveId: PARENT,
    principalId: VOTER,
    active: true,
    waveOpen: true,
    isManager: false,
  } as never);
});

const nothingUploaded = () => {
  expect(describeDrop).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(uploadDoc).not.toHaveBeenCalled();
  expect(run).not.toHaveBeenCalled();
};

describe("making a wave on the 6529 Network refuses before any upload", () => {
  it("a group the network doesn't have", async () => {
    groupsAre([VIEW_GROUP]);
    await expect(
      create({ config: config({ canView: VIEW_GROUP }) })
    ).resolves.toEqual({
      kind: "failed",
      message:
        "The group for who can see this wave isn't on the 6529 Network yet, so a new wave can't use it. Choose a Network group that matches your access rules.",
    });
    nothingUploaded();
  });

  it("an admin group that lets everyone in", async () => {
    groupsAre([], [ADMIN_GROUP]);
    await expect(
      create({ config: config({ admin: ADMIN_GROUP }) })
    ).resolves.toEqual({
      kind: "failed",
      message:
        "The wave's admin group lets everyone in, so it can't manage a wave. Choose another group, or leave it empty so only you manage the wave.",
    });
    nothingUploaded();
  });

  it("a public subwave when parent access is unknown", async () => {
    mockParent();
    await expect(create({ parentWaveId: PARENT })).resolves.toEqual({
      kind: "failed",
      message:
        "Choose an access group for this subwave. The Network could not confirm that its parent is public.",
    });
    expect(waves.getWaveRights).not.toHaveBeenCalled();
    nothingUploaded();
  });

  it("a parent the signer doesn't manage", async () => {
    await expect(create({ parentWaveId: PARENT })).resolves.toEqual({
      kind: "failed",
      message:
        "Only this wave's managers on the 6529 Network can add a subwave to it.",
    });
    nothingUploaded();
  });

  it("a last wave from this wallet that may still land", async () => {
    // The first wave: signed, uploaded, then no block in time.
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign({
          txId: TX,
          typedData: {
            primaryType: "WaveCreate",
            message: { header: { expiresAt: String(Date.now() + 600_000) } },
          },
        });
        throw new ChainOperationError("timeout", "Stopped waiting.");
      }
    );
    await expect(create()).resolves.toMatchObject({ kind: "pending" });
    expect(upload).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();
    // The node still holds it in its pool.
    txRead.mockResolvedValue({
      tx: { status: "pending" },
      heights: {
        headHeight: 75_402,
        finalizedHeight: 75_400,
        finalizedTime: Date.now(),
      },
    });
    await expect(create()).resolves.toEqual({
      kind: "pending",
      message:
        "Your last new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you make another.",
      txId: TX,
    });
    nothingUploaded();
  });
});
