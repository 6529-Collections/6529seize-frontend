import { bytesToString, type Hex } from "viem";
import type { Config } from "wagmi";
import { objectId } from "@/lib/chain/codec/ids";
import { WAVE_CREATE } from "@/lib/chain/codec/ops";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  ChainNonceGoneError,
  ChainOperationError,
  runOperation,
  verifyDraft,
} from "@/lib/chain-identity/operation";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { docCid } from "@/lib/chain-waves/docs";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import { legacyObjectId, LegacyObjectKind } from "@/lib/chain-waves/ids";
import {
  assertPlainDescription,
  newWaveDocument,
} from "@/lib/chain-waves/waveCreateDocument";
import {
  createdWaveId,
  NO_GROUP,
  waveCreate,
} from "@/lib/chain-waves/waveCreateOps";
import {
  createChainWave,
  forgetPendingWaves,
  waveListed,
  LastWaveMadeError,
  WavePendingError,
  type ChainWaveCreateInput,
  type NewWaveContent,
} from "@/lib/chain-waves/waveCreateWriters";
import { draftOf, VOTER, WALLET } from "./wavesDraftFixture";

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
const mockWalletSign = jest.fn();
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(() => ({ keyType: 1, sign: mockWalletSign })),
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
}));

const mockSignsNetwork = jest.fn(() => false);
jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  desktopWalletSignsNetwork: () => mockSignsNetwork(),
}));

const config = {} as Config;
const NOW = 1_765_540_000_000;
const TX: Hex = `0x${"c3".repeat(32)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const PARENT_UUID = "6f1d2b1e-6a0c-4f43-9e47-0d3f0b4c2a11";
const PARENT_CHAIN: Hex = `0x${"22".repeat(32)}`;
const OTHER: Hex = `0x${"23".repeat(32)}`;
const CDN = "https://d3lqz0a4bldqgf.cloudfront.net";
const VIEW_GROUP = "collectors-8XgTj4pyR2Vk1y3wHqM7bN";
const CHAT_GROUP = "chatters-2Hd9xQe5vN7bLm4kRt8wYz";
const ADMIN_GROUP = "admins-5Fq2wRt8yU3iO9pA1sD4fG";

/**
 * The documents 6529.io's backend mirror tests read
 * (`SITE_WAVE_DOC_PLAIN` and `SITE_WAVE_DOC_FULL` in its
 * waves-chain-mirror.objects.fixture.ts, there with its CLOUDFRONT_LINK).
 * The writer must produce these same bytes.
 */
const SITE_WAVE_DOC_PLAIN =
  '{"admin_drop_deletion_enabled":false,"chat":{"enabled":true,"links_disabled":false},' +
  '"created_at":1765540000000,"description":[{"content":"A place to talk about the cards","media":[]}],' +
  '"kind":"wave","name":"Card talk","v":1}\n';
const SITE_WAVE_DOC_FULL =
  '{"admin_drop_deletion_enabled":true,"chat":{"enabled":true,"links_disabled":true},' +
  '"created_at":1765540000000,"description":[{"content":"The rules are below",' +
  `"media":[{"mime_type":"image/png","url":"${CDN}/drops/rules.png"}]},` +
  `{"media":[{"mime_type":"video/mp4","url":"${CDN}/drops/intro.mp4"}]}],` +
  '"kind":"wave","metadata":{"wave_display.rules.custom":"Be kind"},"name":"Card talk",' +
  `"parent_wave":"${PARENT_UUID}","picture":"${CDN}/waves/card-talk.png","v":1}\n`;

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const uploadDoc = chainGateway.uploadDoc as jest.Mock;
const groupRead = chainGatewayGet as jest.Mock;
const run = runOperation as jest.Mock;
const txRead = chainGateway.readTx as jest.Mock;
const actor = { kind: "wallet", address: WALLET } as const;

/**
 * The node's read of the last wave: the transaction as it holds it, or
 * null, with the node's finalized time (null when its answer gave none).
 */
const nodeSays = (tx: unknown, finalizedTime: number | null = NOW) =>
  txRead.mockResolvedValue({
    tx,
    heights: { headHeight: 75_402, finalizedHeight: 75_400, finalizedTime },
  });

const inBlock = {
  draft: {
    txId: TX,
    typedData: {
      primaryType: "WaveCreate",
      message: { header: { expiresAt: String(NOW + 600_000) } },
    },
  },
  status: { status: "in_block" as const, height: 75_400 },
};

/** A group on the chain, by its chain id; `everyone` lets everyone in. */
const chainGroup = (chainId: Hex, everyone = false, version = 3) => ({
  groupId: chainId,
  version,
  definition: {
    version,
    predicateMode: "all_clauses",
    clauses: everyone ? [] : [{ kind: "tdh" }],
  },
});

/** The gateway's groups: every one asked for is there, unless listed. */
const groupsAre = (
  missing: readonly string[] = [],
  everyone: readonly string[] = []
) =>
  groupRead.mockImplementation(async (path: string) => {
    const chainId = path.replace("/v1/groups/", "") as Hex;
    const by6529io = [VIEW_GROUP, CHAT_GROUP, ADMIN_GROUP].find(
      (id) => chainGroupIdOf(id) === chainId
    );
    if (by6529io !== undefined && missing.includes(by6529io)) return null;
    return chainGroup(
      chainId,
      by6529io !== undefined && everyone.includes(by6529io)
    );
  });

const parentWave = (overrides: Record<string, unknown> = {}) =>
  ({
    waveId: PARENT_CHAIN,
    readGroup: NO_GROUP,
    legacyId: null,
    version: 2,
    controller: VOTER,
    status: "open",
    policyVersion: 1,
    ...overrides,
  }) as never;

const PLAIN: NewWaveContent = {
  picture: null,
  description: {
    parts: [{ content: "A place to talk about the cards", media: [] }],
  },
};

/** The form's uploads: called only once every check has passed. */
let uploads: jest.Mock<Promise<NewWaveContent>, []>;
const uploading = (content: NewWaveContent) => {
  uploads = jest.fn(async () => content);
  return uploads;
};

const input = (
  overrides: Partial<ChainWaveCreateInput> = {}
): ChainWaveCreateInput => ({
  name: "Card talk",
  content: uploading(PLAIN),
  chatEnabled: true,
  linksDisabled: false,
  adminDropDeletionEnabled: false,
  metadata: null,
  parentWaveId: null,
  groups: { read: null, post: null, admin: null },
  ...overrides,
});

const stored = (): string =>
  bytesToString(uploadDoc.mock.calls.at(-1)?.[0] as Uint8Array);

let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  forgetPendingWaves();
  clock = jest.spyOn(Date, "now").mockReturnValue(NOW);
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  uploadDoc.mockResolvedValue({});
  groupsAre();
  gateway.getWave.mockResolvedValue(parentWave());
  gateway.getWaveRights.mockResolvedValue({
    waveId: PARENT_CHAIN,
    principalId: VOTER,
    active: true,
    waveOpen: true,
    isManager: true,
  });
  run.mockReset();
});

afterEach(() => {
  clock.mockRestore();
});

describe("WAVE_CREATE", () => {
  const CID = docCid(new TextEncoder().encode(SITE_WAVE_DOC_PLAIN));
  const READ: Hex = `0x${"a1".repeat(32)}`;

  it("makes a chat wave the signer controls, following each group's current version", () => {
    expect(
      waveCreate(VOTER, actor, {
        readGroup: { groupId: READ, version: 0 },
        postGroup: NO_GROUP,
        adminGroup: NO_GROUP,
        metadataCid: CID,
      })
    ).toEqual({
      primaryType: "WaveCreate",
      request: {
        opType: "WAVE_CREATE",
        principal: VOTER,
        keyType: 1,
        signer: WALLET.toLowerCase(),
        body: {
          waveType: 1,
          controller: null,
          readGroup: { groupId: READ, version: 0 },
          postGroup: { groupId: ZERO, version: 0 },
          adminGroup: { groupId: ZERO, version: 0 },
          metadataCid: CID,
        },
      },
    });
  });

  it("names the body's fields as the pinned typed data does", () => {
    const body = waveCreate(VOTER, actor, {
      readGroup: NO_GROUP,
      postGroup: NO_GROUP,
      adminGroup: NO_GROUP,
      metadataCid: CID,
    }).request.body as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(
      pinnedTypes("WaveCreate")?.["WaveCreateBody"]?.map((field) => field.name)
    );
  });

  it("drafts a body whose digest under the pinned types is the chain codec's txId", () => {
    const operation = waveCreate(VOTER, actor, {
      readGroup: { groupId: READ, version: 0 },
      postGroup: NO_GROUP,
      adminGroup: NO_GROUP,
      metadataCid: CID,
    });
    const group = (groupId: Hex) => ({ groupId, version: 0 });
    const draft = draftOf(
      WAVE_CREATE,
      {},
      {
        waveType: 1,
        controller: ZERO,
        readGroup: group(READ),
        postGroup: group(ZERO),
        adminGroup: group(ZERO),
        metadataCid: CID,
      },
      {
        waveType: 1,
        controller: ZERO,
        readGroup: group(READ),
        postGroup: group(ZERO),
        adminGroup: group(ZERO),
        metadataCid: CID,
      }
    );
    expect(() =>
      verifyDraft(draft, operation.request, operation.primaryType)
    ).not.toThrow();
  });

  it("gives the wave the id the chain does: ObjectId(txId, 0, 0x0501)", () => {
    expect(createdWaveId(TX)).toBe(objectId(TX, 0, 0x0501).toLowerCase());
    expect(createdWaveId(TX)).not.toBe(objectId(TX, 0, 0x0601).toLowerCase());
  });

  it.each([
    [
      "a version pinned on no group",
      { groupId: ZERO, version: 1 },
      "readGroup pins a version of no group",
    ],
    [
      "a group id that isn't 32 bytes",
      { groupId: "0x1234" as Hex, version: 0 },
      "readGroup is not a 32-byte id",
    ],
  ])("refuses %s", (_name, readGroup, message) => {
    expect(() =>
      waveCreate(VOTER, actor, {
        readGroup,
        postGroup: NO_GROUP,
        adminGroup: NO_GROUP,
        metadataCid: CID,
      })
    ).toThrow(message);
  });

  it("refuses a document id that isn't a raw sha2-256 CID", () => {
    expect(() =>
      waveCreate(VOTER, actor, {
        readGroup: NO_GROUP,
        postGroup: NO_GROUP,
        adminGroup: NO_GROUP,
        metadataCid: `0x0170${"ab".repeat(32)}`,
      })
    ).toThrow("metadataCid is not a raw sha2-256 CID");
  });
});

describe("the new wave's document", () => {
  const base = {
    name: "Card talk",
    picture: null,
    description: [{ content: "A place to talk about the cards", media: [] }],
    chatEnabled: true,
    linksDisabled: false,
    adminDropDeletionEnabled: false,
    parentWave: null,
    metadata: null,
    createdAt: NOW,
  };

  it("writes the bytes 6529.io's mirror tests read, with every unset key left out", () => {
    const document = newWaveDocument(base);
    expect(bytesToString(document.bytes)).toBe(SITE_WAVE_DOC_PLAIN);
    expect(document.cid).toBe(docCid(document.bytes));
  });

  it("writes a picture, a parent, media and display settings only when set", () => {
    const document = newWaveDocument({
      ...base,
      name: "  Card talk ",
      picture: `${CDN}/waves/card-talk.png`,
      description: [
        {
          content: "The rules are below",
          media: [{ url: `${CDN}/drops/rules.png`, mime_type: "image/png" }],
        },
        {
          content: "  ",
          media: [{ url: `${CDN}/drops/intro.mp4`, mime_type: "video/mp4" }],
        },
      ],
      linksDisabled: true,
      adminDropDeletionEnabled: true,
      parentWave: PARENT_UUID,
      metadata: { "wave_display.rules.custom": "Be kind" },
    });
    expect(bytesToString(document.bytes)).toBe(SITE_WAVE_DOC_FULL);
  });

  it("never writes null, replies, slow mode or a legacy id", () => {
    const text = bytesToString(
      newWaveDocument({ ...base, picture: "", parentWave: "", metadata: {} })
        .bytes
    );
    expect(text).toBe(SITE_WAVE_DOC_PLAIN);
    expect(text).not.toMatch(/null|replies|slow_mode|legacy_id|serial_no/);
  });

  it.each([
    ["an empty name", "   "],
    ["a name over 250 characters", "x".repeat(251)],
  ])("refuses %s", (_name, name) => {
    expect(() => newWaveDocument({ ...base, name })).toThrow(
      "A wave's name has 1 to 250 characters."
    );
  });

  it("refuses a document over 1 MiB", () => {
    expect(() =>
      newWaveDocument({
        ...base,
        description: [{ content: "x".repeat(1_048_576), media: [] }],
      })
    ).toThrow("This description is too long for the 6529 Network.");
  });

  it.each([
    ["a title", { title: "Hello", parts: [{ content: "Hi" }] }],
    [
      "a mention",
      { mentioned_users: [{}], parts: [{ content: "@[someone]" }] },
    ],
    ["a wave mention", { mentioned_waves: [{}], parts: [{ content: "Hi" }] }],
    ["an NFT link", { referenced_nfts: [{}], parts: [{ content: "Hi" }] }],
    ["drop metadata", { metadata: [{}], parts: [{ content: "Hi" }] }],
    [
      "a quoted post",
      { parts: [{ content: "Hi", quoted_drop: { drop_id: "d" } }] },
    ],
    ["an attachment", { parts: [{ content: "Hi", attachments: [{}] }] }],
    [
      "an upload attachment",
      { parts: [{ content: "Hi", uploaded_attachments: [{}] }] },
    ],
    ["a group mention", { parts: [{ content: "Hi", mentioned_groups: [{}] }] }],
  ])("refuses a description with %s", (_name, description) => {
    expect(() => assertPlainDescription(description)).toThrow(
      "A new wave's description can hold text and media only."
    );
  });

  it("takes a description of text and media", () => {
    expect(() =>
      assertPlainDescription({
        title: null,
        parts: [{ content: "Hi", quoted_drop: null, attachments: [] }],
        mentioned_users: [],
        referenced_nfts: [],
        metadata: [],
      })
    ).not.toThrow();
  });
});

describe("createChainWave", () => {
  it("uploads, stores the document, then signs WAVE_CREATE with the wallet, with no groups", async () => {
    run.mockResolvedValueOnce(inBlock);
    const onStage = jest.fn();

    const receipt = await createChainWave(config, WALLET, input({ onStage }));

    expect(uploads).toHaveBeenCalledTimes(1);
    expect(uploads.mock.invocationCallOrder[0]).toBeLessThan(
      uploadDoc.mock.invocationCallOrder[0] ?? 0
    );
    expect(stored()).toBe(SITE_WAVE_DOC_PLAIN);
    const cid = docCid(uploadDoc.mock.calls[0]?.[0] as Uint8Array);
    const [request, primaryType] = run.mock.calls[0] ?? [];
    expect(primaryType).toBe("WaveCreate");
    expect(request).toMatchObject({
      opType: "WAVE_CREATE",
      principal: VOTER,
      keyType: 1,
      signer: WALLET.toLowerCase(),
      body: {
        waveType: 1,
        controller: null,
        readGroup: { groupId: ZERO, version: 0 },
        postGroup: { groupId: ZERO, version: 0 },
        adminGroup: { groupId: ZERO, version: 0 },
        metadataCid: cid,
      },
    });
    expect(receipt).toEqual({
      waveId: createdWaveId(TX),
      txId: TX,
      metadataCid: cid,
    });
    expect(groupRead).not.toHaveBeenCalled();
    expect(uploadDoc.mock.invocationCallOrder[0]).toBeLessThan(
      run.mock.invocationCallOrder[0] ?? 0
    );
    expect(onStage).toHaveBeenCalledWith("preparing");
  });

  it("uses groups already on the 6529 Network, each at its current version, read before anything is uploaded", async () => {
    run.mockResolvedValueOnce(inBlock);
    await createChainWave(
      config,
      WALLET,
      input({
        groups: { read: VIEW_GROUP, post: CHAT_GROUP, admin: ADMIN_GROUP },
      })
    );
    expect(groupRead.mock.invocationCallOrder.at(-1)).toBeLessThan(
      uploads.mock.invocationCallOrder[0] ?? 0
    );
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      body: {
        readGroup: { groupId: chainGroupIdOf(VIEW_GROUP), version: 0 },
        postGroup: { groupId: chainGroupIdOf(CHAT_GROUP), version: 0 },
        adminGroup: { groupId: chainGroupIdOf(ADMIN_GROUP), version: 0 },
      },
    });
  });

  it("makes the admin group the post group while chat is off", async () => {
    run.mockResolvedValueOnce(inBlock);
    await createChainWave(
      config,
      WALLET,
      input({
        chatEnabled: false,
        groups: { read: null, post: CHAT_GROUP, admin: ADMIN_GROUP },
      })
    );
    const admin = { groupId: chainGroupIdOf(ADMIN_GROUP), version: 0 };
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      body: { postGroup: admin, adminGroup: admin },
    });
    expect(stored()).toContain('"chat":{"enabled":false');
  });

  it.each([
    ["a wave", null],
    ["a subwave", PARENT_CHAIN],
  ])(
    "refuses %s with chat off and no admin group before anything is read, uploaded or signed",
    async (_kind, parentWaveId) => {
      // Its post group would be the zero group: anyone, for posting.
      const failure: unknown = await createChainWave(
        config,
        WALLET,
        input({
          chatEnabled: false,
          parentWaveId,
          parentIsSubwave: false,
          groups: { read: null, post: CHAT_GROUP, admin: null },
        })
      ).catch((error: unknown) => error);
      expect((failure as Error).message).toBe(
        "To turn chat off, choose an admin group. Or keep chat on."
      );
      expect(identityByWallet).not.toHaveBeenCalled();
      expect(groupRead).not.toHaveBeenCalled();
      expect(uploads).not.toHaveBeenCalled();
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("makes a subwave of a top-level wave its signer manages, naming the parent's 6529.io id", async () => {
    run.mockResolvedValueOnce(inBlock);
    await createChainWave(
      config,
      WALLET,
      input({ parentWaveId: PARENT_CHAIN, parentIsSubwave: false })
    );
    expect(gateway.getWaveRights).toHaveBeenCalledWith(
      PARENT_CHAIN,
      VOTER,
      undefined
    );
    expect(JSON.parse(stored())).toMatchObject({ parent_wave: PARENT_CHAIN });
    expect(gateway.getWaveRights.mock.invocationCallOrder[0]).toBeLessThan(
      uploads.mock.invocationCallOrder[0] ?? 0
    );
  });

  it("checks a moved parent under its derived chain id, and names it by its 6529.io id", async () => {
    const derived = legacyObjectId(PARENT_UUID, LegacyObjectKind.WAVE);
    gateway.getWave.mockImplementation(async (id: Hex) =>
      id === derived
        ? parentWave({ waveId: derived, legacyId: PARENT_UUID })
        : null
    );
    gateway.getWaveRights.mockResolvedValue({
      waveId: derived,
      principalId: VOTER,
      active: true,
      waveOpen: true,
      isManager: true,
    });
    run.mockResolvedValueOnce(inBlock);
    await createChainWave(
      config,
      WALLET,
      input({ parentWaveId: PARENT_UUID, parentIsSubwave: false })
    );
    expect(gateway.getWave).toHaveBeenCalledWith(derived, undefined);
    expect(gateway.getWaveRights).toHaveBeenCalledWith(
      derived,
      VOTER,
      undefined
    );
    expect(JSON.parse(stored())).toMatchObject({ parent_wave: PARENT_UUID });
  });

  it.each([
    [
      "who can see",
      { read: VIEW_GROUP, post: null, admin: null },
      VIEW_GROUP,
      "who can see this wave",
    ],
    [
      "who can post",
      { read: null, post: CHAT_GROUP, admin: null },
      CHAT_GROUP,
      "who can post in this wave",
    ],
    [
      "who manages",
      { read: null, post: null, admin: ADMIN_GROUP },
      ADMIN_GROUP,
      "who manages this wave",
    ],
  ])(
    "refuses a group for %s that isn't on the 6529 Network, before anything is uploaded, stored or signed",
    async (_role, groups, missing, words) => {
      groupsAre([missing]);
      await expect(
        createChainWave(config, WALLET, input({ groups }))
      ).rejects.toThrow(
        `The group for ${words} isn't on the 6529 Network yet, so a new wave can't use it.`
      );
      expect(uploads).not.toHaveBeenCalled();
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("refuses an admin group that lets everyone in, before anything is uploaded, stored or signed", async () => {
    groupsAre([], [ADMIN_GROUP]);
    await expect(
      createChainWave(
        config,
        WALLET,
        input({ groups: { read: null, post: null, admin: ADMIN_GROUP } })
      )
    ).rejects.toThrow(
      "The wave's admin group lets everyone in, so it can't manage a wave. Choose another group, or leave it empty so only you manage the wave."
    );
    expect(uploads).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("asks for another admin group in a subwave, where an empty one takes the parent's", async () => {
    groupsAre([ADMIN_GROUP]);
    const failure: unknown = await createChainWave(
      config,
      WALLET,
      input({
        parentWaveId: PARENT_CHAIN,
        parentIsSubwave: false,
        groups: { read: null, post: null, admin: ADMIN_GROUP },
      })
    ).catch((error: unknown) => error);
    expect((failure as Error).message).toBe(
      "The group for who manages this wave isn't on the 6529 Network yet, so a new wave can't use it. Choose another group."
    );
    expect(uploads).not.toHaveBeenCalled();
  });

  describe.each(["read", "post", "admin"] as const)(
    "a selected %s group",
    (role) => {
      it.each([
        ["missing definition", undefined],
        ["unknown mode", { predicateMode: "other", clauses: [] }],
        ["missing clauses", { predicateMode: "all_clauses" }],
        ["contradictory list", { predicateMode: "list_only", clauses: [{}] }],
      ] as const)(
        "rejects %s before any upload or signature",
        async (_case, definition) => {
          const groups = {
            read: null,
            post: null,
            admin: null,
            [role]: VIEW_GROUP,
          };
          groupRead.mockResolvedValue({
            ...chainGroup(chainGroupIdOf(VIEW_GROUP)),
            definition,
          });
          await expect(
            createChainWave(config, WALLET, input({ groups }))
          ).rejects.toMatchObject({
            reason: "draft_mismatch",
          });
          expect(uploads).not.toHaveBeenCalled();
          expect(uploadDoc).not.toHaveBeenCalled();
          expect(run).not.toHaveBeenCalled();
        }
      );
    }
  );

  it("does not suggest an empty admin group when chat is off", async () => {
    groupsAre([], [ADMIN_GROUP]);
    await expect(
      createChainWave(
        config,
        WALLET,
        input({
          chatEnabled: false,
          groups: { read: null, post: null, admin: ADMIN_GROUP },
        })
      )
    ).rejects.toThrow(/Choose another group\.$/);
    expect(uploads).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("does not use an everyone group as a restricted parent’s read boundary", async () => {
    groupsAre([], [VIEW_GROUP]);
    gateway.getWave.mockResolvedValue(
      parentWave({ readGroup: { groupId: OTHER, version: 0 } })
    );
    await expect(
      createChainWave(
        config,
        WALLET,
        input({
          parentWaveId: PARENT_CHAIN,
          parentIsSubwave: false,
          groups: { read: VIEW_GROUP, post: null, admin: null },
        })
      )
    ).rejects.toThrow("Choose an access group for this subwave.");
    expect(uploads).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  describe("group access at signing", () => {
    const id = chainGroupIdOf(VIEW_GROUP);
    const same = { groupId: id, version: 0 };
    const subwave = () =>
      input({
        parentWaveId: PARENT_CHAIN,
        parentIsSubwave: false,
        groups: { read: VIEW_GROUP, post: null, admin: null },
      });

    const draft = () =>
      run.mockImplementationOnce(
        async (
          _request: unknown,
          _type: unknown,
          signer: { sign: (draft: unknown) => Promise<unknown> }
        ) => {
          await signer.sign(inBlock.draft);
          return inBlock;
        }
      );

    it.each([
      ["a different restricted group", { groupId: OTHER, version: 0 }],
      ["a pinned definition of the same group", { ...same, version: 3 }],
      ["an unknown read policy", undefined],
    ] as const)("blocks %s before uploads", async (_label, readGroup) => {
      gateway.getWave.mockResolvedValue(parentWave({ readGroup }));
      await expect(createChainWave(config, WALLET, subwave())).rejects.toThrow(
        "Use the same current access group"
      );
      expect(uploads).not.toHaveBeenCalled();
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    });

    it.each([
      ["missing", { ...chainGroup(id), version: undefined }],
      ["inconsistent", { ...chainGroup(id), version: 2 }],
      ["zero", chainGroup(id, false, 0)],
      ["fractional", chainGroup(id, false, 3.5)],
      ["out of range", chainGroup(id, false, 0x100000000)],
    ] as const)(
      "blocks an unconfirmed group version %s before uploads",
      async (_reason, group) => {
        gateway.getWave.mockResolvedValue(parentWave({ readGroup: same }));
        groupRead.mockResolvedValue(group);
        await expect(
          createChainWave(config, WALLET, subwave())
        ).rejects.toThrow("could not confirm the current group version");
        expect(uploads).not.toHaveBeenCalled();
        expect(run).not.toHaveBeenCalled();
      }
    );

    it("checks the same live group before upload and again after drafting", async () => {
      gateway.getWave.mockResolvedValue(parentWave({ readGroup: same }));
      draft();
      await createChainWave(config, WALLET, subwave());
      expect(run.mock.calls[0]?.[0]).toMatchObject({
        body: { readGroup: same },
      });
      expect(groupRead).toHaveBeenCalledTimes(2);
      expect(gateway.getWaveRights).toHaveBeenCalledTimes(2);
      expect(groupRead.mock.invocationCallOrder[1]).toBeGreaterThan(
        run.mock.invocationCallOrder[0] ?? 0
      );
      expect(mockWalletSign).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        "the parent becomes public",
        () => gateway.getWave.mockResolvedValue(parentWave()),
      ],
      [
        "the parent changes groups",
        () =>
          gateway.getWave.mockResolvedValue(
            parentWave({ readGroup: { ...same, groupId: OTHER } })
          ),
      ],
      [
        "the parent settings change",
        () =>
          gateway.getWave.mockResolvedValue(
            parentWave({ readGroup: same, version: 3 })
          ),
      ],
      [
        "the policy changes",
        () =>
          gateway.getWave.mockResolvedValue(
            parentWave({ readGroup: same, policyVersion: 2 })
          ),
      ],
      [
        "the group changes definition",
        () => groupRead.mockResolvedValue(chainGroup(id, false, 4)),
      ],
      [
        "the group opens",
        () => groupRead.mockResolvedValue(chainGroup(id, true)),
      ],
      [
        "the manager check fails",
        () => gateway.getWaveRights.mockResolvedValue(null),
      ],
    ] as const)(
      "stops before the wallet if %s during upload",
      async (_label, change) => {
        gateway.getWave.mockResolvedValue(parentWave({ readGroup: same }));
        draft();
        const beforeSubmit = jest.fn();
        await expect(
          createChainWave(config, WALLET, {
            ...subwave(),
            beforeSubmit,
            content: async () => {
              change();
              return PLAIN;
            },
          })
        ).rejects.toThrow(
          /Access changed|access group|confirm that you manage/
        );
        expect(uploadDoc).toHaveBeenCalledTimes(1);
        expect(mockWalletSign).not.toHaveBeenCalled();
        expect(beforeSubmit).not.toHaveBeenCalled();
      }
    );

    describe.each([null, PARENT_CHAIN])("with parent %s", (parentWaveId) => {
      describe.each(["read", "post", "admin"] as const)(
        "selected %s group",
        (role) => {
          it.each([
            ["changes version", chainGroup(id, false, 4)],
            ["opens without a version change", chainGroup(id, true)],
          ] as const)(
            "does not sign when the group %s",
            async (_reason, current) => {
              draft();
              groupRead
                .mockResolvedValueOnce(chainGroup(id))
                .mockResolvedValue(current);
              await expect(
                createChainWave(
                  config,
                  WALLET,
                  input({
                    parentWaveId,
                    groups: {
                      read: null,
                      post: null,
                      admin: null,
                      [role]: VIEW_GROUP,
                    },
                  })
                )
              ).rejects.toThrow(/Access changed|admin group lets everyone in/);
              expect(groupRead).toHaveBeenCalledTimes(2);
              expect(mockWalletSign).not.toHaveBeenCalled();
            }
          );
        }
      );

      it("rechecks each selected group and signs once for an unchanged selection", async () => {
        draft();
        await createChainWave(
          config,
          WALLET,
          input({
            parentWaveId,
            groups: { read: VIEW_GROUP, post: CHAT_GROUP, admin: ADMIN_GROUP },
          })
        );
        expect(groupRead).toHaveBeenCalledTimes(6);
        expect(mockWalletSign).toHaveBeenCalledTimes(1);
      });
    });

    it("rechecks only the admin group when it also controls disabled chat", async () => {
      draft();
      await createChainWave(
        config,
        WALLET,
        input({
          chatEnabled: false,
          groups: { read: null, post: CHAT_GROUP, admin: ADMIN_GROUP },
        })
      );
      expect(groupRead).toHaveBeenCalledTimes(2);
      const path = "/v1/groups/" + chainGroupIdOf(ADMIN_GROUP);
      expect(groupRead).toHaveBeenNthCalledWith(1, path, expect.anything());
      expect(groupRead).toHaveBeenNthCalledWith(2, path, expect.anything());
      expect(mockWalletSign).toHaveBeenCalledTimes(1);
    });

    it("stops if a selected group no longer has a confirmed version", async () => {
      draft();
      groupRead
        .mockResolvedValueOnce(chainGroup(id))
        .mockResolvedValue({ ...chainGroup(id), version: undefined });
      await expect(createChainWave(config, WALLET, subwave())).rejects.toThrow(
        "could not confirm the current group version"
      );
      expect(mockWalletSign).not.toHaveBeenCalled();
    });

    it("still allows a different group under a public parent", async () => {
      draft();
      await createChainWave(config, WALLET, subwave());
      expect(mockWalletSign).toHaveBeenCalledTimes(1);
    });

    it("rechecks a public parent before signing a public child", async () => {
      gateway.getWave
        .mockResolvedValueOnce(parentWave())
        .mockResolvedValue(parentWave({ readGroup: same }));
      draft();
      await expect(
        createChainWave(config, WALLET, input({ parentWaveId: PARENT_CHAIN }))
      ).rejects.toThrow("Choose an access group");
      expect(mockWalletSign).not.toHaveBeenCalled();
    });
  });

  it("takes a group of everyone to see or post", async () => {
    groupsAre([], [VIEW_GROUP]);
    run.mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(
        config,
        WALLET,
        input({ groups: { read: VIEW_GROUP, post: null, admin: null } })
      )
    ).resolves.toMatchObject({ txId: TX });
  });

  it("refuses a group the gateway answers for under another id", async () => {
    groupRead.mockResolvedValue(chainGroup(OTHER));
    const failure: unknown = await createChainWave(
      config,
      WALLET,
      input({ groups: { read: VIEW_GROUP, post: null, admin: null } })
    ).catch((error: unknown) => error);
    expect(failure).toMatchObject({ reason: "draft_mismatch" });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    [
      "isn't on the 6529 Network",
      () => gateway.getWave.mockResolvedValue(null),
      "This wave isn't on the 6529 Network, so a subwave can't be made in it here.",
    ],
    [
      "has restricted reads",
      () =>
        gateway.getWave.mockResolvedValue(
          parentWave({ readGroup: { groupId: OTHER, version: 0 } })
        ),
      "Choose an access group for this subwave.",
    ],
    [
      "has unknown read permissions",
      () =>
        gateway.getWave.mockResolvedValue(parentWave({ readGroup: undefined })),
      "Choose an access group for this subwave.",
    ],
    [
      "is closed",
      () => gateway.getWave.mockResolvedValue(parentWave({ status: "closed" })),
      "This wave is closed, so it can't get a new subwave.",
    ],
    [
      "the signer doesn't manage",
      () =>
        gateway.getWaveRights.mockResolvedValue({
          waveId: PARENT_CHAIN,
          principalId: VOTER,
          active: true,
          waveOpen: true,
          isManager: false,
        }),
      "Only this wave's managers on the 6529 Network can add a subwave to it.",
    ],
    [
      "has rights the gateway can't read",
      () => gateway.getWaveRights.mockResolvedValue(null),
      "The 6529 Network couldn't confirm that you manage this wave.",
    ],
  ])(
    "refuses a subwave of a wave that %s, before anything is uploaded, stored or signed",
    async (_name, arrange, message) => {
      arrange();
      await expect(
        createChainWave(
          config,
          WALLET,
          input({ parentWaveId: PARENT_CHAIN, parentIsSubwave: false })
        )
      ).rejects.toThrow(message);
      expect(uploads).not.toHaveBeenCalled();
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("refuses a subwave of a subwave before anything is read", async () => {
    await expect(
      createChainWave(
        config,
        WALLET,
        input({ parentWaveId: PARENT_UUID, parentIsSubwave: true })
      )
    ).rejects.toThrow("A subwave can't have subwaves of its own.");
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(uploads).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses an empty name before anything is read or uploaded", async () => {
    await expect(
      createChainWave(config, WALLET, input({ name: " " }))
    ).rejects.toThrow("A wave's name has 1 to 250 characters.");
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(uploads).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a title",
      {
        title: "Welcome",
        parts: [{ content: "Hi", media: [] }],
      },
    ],
    [
      "a mention",
      {
        parts: [{ content: "Hi @[someone]", media: [] }],
        mentioned_users: [{ mentioned_profile_id: "p" }],
      },
    ],
    [
      "a quoted post",
      {
        parts: [{ content: "Hi", quoted_drop: { drop_id: "d" }, media: [] }],
      },
    ],
  ])(
    "stores and signs nothing for a description with %s, which the form refuses before uploading",
    async (_name, description) => {
      const failure: unknown = await createChainWave(
        config,
        WALLET,
        input({
          content: uploading({ picture: null, description }),
        })
      ).catch((error: unknown) => error);
      expect((failure as Error).message).toBe(
        "A new wave's description can hold text and media only. Remove the title, mentions, quoted posts, NFT links and attachments, then try again."
      );
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("allows Desktop signing when the tables match", async () => {
    mockSignsNetwork.mockReturnValueOnce(true);
    run.mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(config, WALLET, input({ inDesktop: true }))
    ).resolves.toMatchObject({ txId: TX });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("refuses an incompatible Desktop before anything is read, uploaded or signed", async () => {
    await expect(
      createChainWave(config, WALLET, input({ inDesktop: true }))
    ).rejects.toThrow(
      "This version of 6529 Desktop can't sign a new wave. Update 6529 Desktop or open 6529.io in your browser."
    );
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(uploads).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("uploads once when a nonce clash makes it draft again", async () => {
    run
      .mockRejectedValueOnce(new ChainNonceGoneError(inBlock.draft as never))
      .mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(run).toHaveBeenCalledTimes(2);
    expect(uploads).toHaveBeenCalledTimes(1);
  });

  it("keeps the signature local if its required setup checkpoint cannot be saved", async () => {
    const sent = jest.fn();
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock.draft);
        sent();
        return inBlock;
      }
    );
    const beforeSubmit = jest.fn(() => {
      throw new Error("storage unavailable");
    });
    await expect(
      createChainWave(config, WALLET, { ...input(), beforeSubmit })
    ).rejects.toThrow("storage unavailable");
    expect(beforeSubmit).toHaveBeenCalledWith(TX, expect.any(Number));
    expect(sent).not.toHaveBeenCalled();
    run.mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
  });

  /** A first wave the wallet signed that no block held in time. */
  const sendPending = async (
    signed: unknown = inBlock.draft,
    failure: Error = new ChainOperationError("timeout", "Stopped waiting.")
  ) => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(signed);
        throw failure;
      }
    );
    return createChainWave(config, WALLET, input()).catch(
      (error: unknown) => error
    );
  };

  it("reads a wave signed that no block held in time as pending, and refuses another while it waits", async () => {
    const failure = await sendPending();
    expect(failure).toBeInstanceOf(WavePendingError);
    // Its transaction, so the page can link to it; its own name in logs.
    expect(failure).toMatchObject({
      reason: "timeout",
      txId: TX,
      name: "WavePendingError",
    });
    expect((failure as Error).message).toBe(
      "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again."
    );

    identityByWallet.mockClear();
    nodeSays({ status: "pending" });
    const again = await createChainWave(config, WALLET, input()).catch(
      (error: unknown) => error
    );
    expect(again).toBeInstanceOf(WavePendingError);
    expect(again).toMatchObject({ reason: "timeout", txId: TX });
    expect((again as Error).message).toBe(
      "Your last new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you make another."
    );
    expect(txRead).toHaveBeenCalledWith(TX, undefined);
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(uploads).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("blocks overlapping creates and holds the receipt until listing", async () => {
    run.mockResolvedValueOnce(inBlock);
    const first = createChainWave(config, WALLET, input());
    await expect(
      createChainWave(config, WALLET, input())
    ).rejects.toMatchObject({
      reason: "timeout",
    });
    await first;
    nodeSays({ status: "final" });
    waveListed("another wave");
    await expect(
      createChainWave(config, WALLET, input())
    ).rejects.toBeInstanceOf(LastWaveMadeError);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("keeps an interrupted signed write until the node answers", async () => {
    const cancelled = new Error("Cancelled");
    expect(await sendPending(inBlock.draft, cancelled)).toBe(cancelled);
    nodeSays({ status: "pending" });
    await expect(
      createChainWave(config, WALLET, input())
    ).rejects.toBeInstanceOf(WavePendingError);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("lets the next wave go once the site lists the last one", async () => {
    await sendPending();
    // 30 seconds later a block holds it.
    clock.mockReturnValue(NOW + 30_000);
    nodeSays({ status: "in_block", height: 75_401 });
    const landed = await createChainWave(config, WALLET, input()).catch(
      (error: unknown) => error
    );
    // The wave it made, so the page can open it.
    expect(landed).toBeInstanceOf(LastWaveMadeError);
    expect(landed).toMatchObject({ waveId: createdWaveId(TX) });
    expect((landed as Error).message).toBe(
      "Your last new wave is made, so nothing was signed. Open it, or press Create again to make another."
    );
    expect(uploads).not.toHaveBeenCalled();

    await expect(
      createChainWave(config, WALLET, input())
    ).rejects.toBeInstanceOf(LastWaveMadeError);
    waveListed(createdWaveId(TX));
    txRead.mockClear();
    run.mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(txRead).not.toHaveBeenCalled();
  });

  it("keeps a signed wave while its refusal can still reverse", async () => {
    const status = { status: "failed" as const, final: false };
    const refusal = new ChainOperationError(
      "failed",
      "Refused",
      null,
      {},
      {
        status,
      }
    );
    expect(await sendPending(inBlock.draft, refusal)).toBe(refusal);
    nodeSays(status);
    await expect(
      createChainWave(config, WALLET, input())
    ).rejects.toBeInstanceOf(WavePendingError);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("forgets a last wave the chain refused", async () => {
    await sendPending();
    nodeSays({
      status: "failed",
      result: { code: 9220, name: "GROUP_NOT_FOUND", detail: 0 },
    });
    run.mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
  });

  // The last wave can land until NOW + 600_000 (its draft's expiresAt).
  it.each<[string, unknown, number | null]>([
    ["the node holds it in its pool", { status: "pending" }, NOW + 599_000],
    [
      "the node holds it in its pool, though its finalized time reaches the end",
      { status: "pending" },
      NOW + 600_000,
    ],
    [
      "the node holds it nowhere, before its finalized time reaches the end",
      null,
      NOW + 599_000,
    ],
    [
      "the node holds it nowhere, and its answer gives no finalized time",
      null,
      null,
    ],
  ])(
    "by the node's time, still refuses the last wave past this computer's end for it: %s",
    async (_state, tx, finalizedTime) => {
      await sendPending();
      // This computer's clock runs ahead of the chain.
      clock.mockReturnValue(NOW + 600_001);
      nodeSays(tx, finalizedTime);
      run.mockResolvedValueOnce(inBlock);
      const again = await createChainWave(config, WALLET, input()).catch(
        (error: unknown) => error
      );
      // Not a second paid wave while the first can still land.
      expect(again).toBeInstanceOf(WavePendingError);
      expect(again).toMatchObject({ txId: TX });
      expect(txRead).toHaveBeenCalledWith(TX, undefined);
      expect(uploads).not.toHaveBeenCalled();
      expect(run).toHaveBeenCalledTimes(1);
    }
  );

  it("by the node's time, forgets the last wave it holds nowhere once its finalized time reaches the end, though this computer's clock is behind", async () => {
    await sendPending();
    clock.mockReturnValue(NOW);
    nodeSays(null, NOW + 600_000);
    run.mockResolvedValueOnce(inBlock);
    await expect(
      createChainWave(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(txRead).toHaveBeenCalledWith(TX, undefined);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("refuses a last wave whose draft gives no end, however late the node's time", async () => {
    await sendPending({
      txId: TX,
      typedData: { primaryType: "WaveCreate", message: { header: {} } },
    });
    // A day on, by this computer's clock and by the node's.
    clock.mockReturnValue(NOW + 86_400_000);
    nodeSays(null, NOW + 86_400_000);
    run.mockResolvedValueOnce(inBlock);
    const again = await createChainWave(config, WALLET, input()).catch(
      (error: unknown) => error
    );
    // Not a second paid wave: a block, the chain's refusal or a reload ends
    // the wait, not a clock.
    expect(again).toBeInstanceOf(WavePendingError);
    expect(again).toMatchObject({ txId: TX });
    expect(txRead).toHaveBeenCalledWith(TX, undefined);
    expect(uploads).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("keeps the last wave when its read fails past the end, then says it is made once a block holds it", async () => {
    await sendPending();
    clock.mockReturnValue(NOW + 600_001);
    txRead.mockRejectedValue(new Error("offline"));
    await expect(createChainWave(config, WALLET, input())).rejects.toThrow();
    expect(uploads).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);

    nodeSays({ status: "in_block", height: 75_401 }, NOW + 600_001);
    const landed = await createChainWave(config, WALLET, input()).catch(
      (error: unknown) => error
    );
    expect(landed).toBeInstanceOf(LastWaveMadeError);
    expect(uploads).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("refuses chat off with no admin group before it reads the last wave", async () => {
    await sendPending();
    txRead.mockClear();
    const failure: unknown = await createChainWave(
      config,
      WALLET,
      input({
        chatEnabled: false,
        groups: { read: null, post: CHAT_GROUP, admin: null },
      })
    ).catch((error: unknown) => error);
    expect((failure as Error).message).toBe(
      "To turn chat off, choose an admin group. Or keep chat on."
    );
    expect(txRead).not.toHaveBeenCalled();
  });

  it("reads a last wave past the time it could land that landed just before, as made", async () => {
    await sendPending();
    clock.mockReturnValue(NOW + 600_001);
    nodeSays({ status: "in_block", height: 75_401 }, NOW + 600_001);
    const landed = await createChainWave(config, WALLET, input()).catch(
      (error: unknown) => error
    );
    // Not a second paid wave: the one it made, to open.
    expect(landed).toBeInstanceOf(LastWaveMadeError);
    expect(landed).toMatchObject({ waveId: createdWaveId(TX) });
    expect(uploads).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
