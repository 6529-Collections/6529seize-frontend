import type { Hex } from "viem";
import type { Config } from "wagmi";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  withNonceRedraft,
} from "@/lib/chain-identity/operation";
import { storeDoc } from "./docs";
import {
  ChainEntryPendingError,
  sendWalletWrite,
  type ChainEntryStage,
} from "./entryWriters";
import { wavesGateway } from "./gateway";
import { chainGroupIdOf } from "./groupIds";
import { resolveWave } from "./ids";
import type { ChainGroupRef } from "./settingsOps";
import { assertGatewayReady, identityOfWallet, walletSigning } from "./signing";
import {
  assertPlainDescription,
  checkedWaveName,
  newWaveDocument,
  type WaveDocumentPart,
} from "./waveCreateDocument";
import { createdWaveId, NO_GROUP, waveCreate } from "./waveCreateOps";

/**
 * Making a wave or a subwave on the 6529 Network: WAVE_CREATE, signed by
 * the connected wallet, whose identity becomes the wave's controller. It
 * checks what the chain would refuse before anything is signed, since a
 * refusal in a block still takes its fee. It keeps the wave's document in
 * the gateway's document store before the wallet signs, and returns once
 * a block holds the write; its block is then followed until final
 * (inBlockWatch.ts). 6529.io shows the wave once its mirror has copied it.
 */

const IN_DESKTOP =
  "Making a wave doesn't work in 6529 Desktop yet. Nothing was signed. Open 6529.io in your web browser to make it.";
const ADMIN_EVERYONE =
  "That admin group lets everyone in, so it can't manage a wave. Choose another group, or leave it empty so only you manage the wave.";
const PARENT_NOT_ON_CHAIN =
  "This wave isn't on the 6529 Network, so a subwave can't be made in it here.";
const PARENT_CLOSED = "This wave is closed, so it can't get a new subwave.";
const PARENT_IS_SUBWAVE = "A subwave can't have subwaves of its own.";
const NOT_PARENT_MANAGER =
  "Only this wave's managers on the 6529 Network can add a subwave to it.";
const RIGHTS_UNKNOWN =
  "The 6529 Network couldn't confirm that you manage this wave. Try again in a minute.";
const OTHER_OBJECT =
  "The 6529 Network gateway answered for a different object. Nothing was signed.";
const WAVE_PENDING =
  "Your new wave was sent to the 6529 Network but isn't in a block yet. Check your waves in a few minutes before you try again.";
const LAST_WAVE_PENDING =
  "Your last new wave was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you make another.";

/** Which of the wave's groups, as its sentences name it. */
type WaveGroupRole = "read" | "post" | "admin";

const ROLE_WORDS: Readonly<Record<WaveGroupRole, string>> = {
  read: "who can see this wave",
  post: "who can post in this wave",
  admin: "who manages this wave",
};

const groupMissing = (role: WaveGroupRole): string =>
  `The group for ${ROLE_WORDS[role]} isn't on the 6529 Network yet, so a new wave can't use it. Choose another group or leave it empty.`;

/** How long the gateway drafts a write to live when it isn't told. */
const DRAFT_VALID_MS = 3_600_000;

const lower = (value: string): string => value.toLowerCase();

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

/**
 * Until when each wallet's last new wave, sent without a block holding it
 * yet, can still land: a second Create before then could make two waves.
 */
const pendingUntil = new Map<string, number>();

/**
 * Refuses in 6529 Desktop, whose wallet forwarding doesn't list
 * WAVE_CREATE yet: before anything is read, uploaded or signed.
 */
export function assertNotInDesktop(inDesktop: boolean | undefined): void {
  if (inDesktop === true) {
    refuse(IN_DESKTOP);
  }
}

/** For tests: forgets every wave still waiting for a block. */
export function forgetPendingWaves(): void {
  pendingUntil.clear();
}

/**
 * The wave's groups, by 6529.io's group ids; null is no group: everyone
 * for `read` and `post`, only the creator for `admin`. `post` is the chat
 * group, used while chat is on.
 */
export interface NewWaveGroups {
  readonly read: string | null;
  readonly post: string | null;
  readonly admin: string | null;
}

export interface ChainWaveCreateInput {
  readonly name: string;
  /** The uploaded picture's URL, or null. */
  readonly picture: string | null;
  /** The description, its media uploaded: text and media only. */
  readonly description: {
    readonly title?: string | null | undefined;
    readonly parts: readonly {
      readonly content?: string | null | undefined;
      readonly quoted_drop?: unknown;
      readonly attachments?: readonly unknown[] | undefined;
      readonly media: readonly {
        readonly url: string;
        readonly mime_type: string;
      }[];
    }[];
    readonly referenced_nfts?: readonly unknown[] | undefined;
    readonly mentioned_users?: readonly unknown[] | undefined;
    readonly mentioned_waves?: readonly unknown[] | undefined;
    readonly metadata?: readonly unknown[] | undefined;
  };
  readonly chatEnabled: boolean;
  readonly linksDisabled: boolean;
  readonly adminDropDeletionEnabled: boolean;
  /** The display settings, `{data_key: data_value}`, or null. */
  readonly metadata: Readonly<Record<string, string>> | null;
  /**
   * For a subwave, the parent's 6529.io id. The menu offers a subwave only
   * on a wave 6529.io lists with no parent of its own.
   */
  readonly parentWaveId: string | null;
  /** 6529.io lists the parent with a parent of its own. */
  readonly parentIsSubwave?: boolean | undefined;
  readonly groups: NewWaveGroups;
  /** The wallet signs through 6529 Desktop's browser forwarding. */
  readonly inDesktop?: boolean | undefined;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
}

/** A new wave a block holds. */
interface ChainWaveCreateReceipt {
  /** The wave's id, which is also its id on 6529.io. */
  readonly waveId: Hex;
  readonly txId: Hex;
  /** Where the gateway's document store keeps the wave's document. */
  readonly metadataCid: Hex;
}

/**
 * The group a 6529.io group is on the 6529 Network, following its current
 * version, or NO_GROUP. Refuses one the chain doesn't hold (the chain's
 * GROUP_NOT_FOUND), and as the admin group one that lets everyone in (its
 * NOT_AUTHORIZED_FOR_OBJECT: every clause holds and there is none).
 */
async function chainGroupFor(
  role: WaveGroupRole,
  groupId: string | null,
  signal?: AbortSignal
): Promise<ChainGroupRef> {
  if (groupId === null) {
    return NO_GROUP;
  }
  const chainId = chainGroupIdOf(groupId);
  const group = await chainGatewayGet<{
    readonly groupId?: string;
    readonly definition?: {
      readonly predicateMode?: string;
      readonly clauses?: readonly unknown[];
    };
  } | null>(`/v1/groups/${chainId}`, {
    signal,
    query: { at: "head" },
    nullOn404: true,
  });
  if (group === null) {
    return refuse(groupMissing(role));
  }
  if (lower(group.groupId ?? "") !== chainId) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  if (
    role === "admin" &&
    group.definition?.predicateMode === "all_clauses" &&
    Array.isArray(group.definition.clauses) &&
    group.definition.clauses.length === 0
  ) {
    refuse(ADMIN_EVERYONE);
  }
  return { groupId: chainId, version: 0 };
}

/**
 * The parent of a new subwave on the 6529 Network: open, and managed by
 * `principalId` by the chain's own rule. The mirror gives the subwave its
 * parent only then, and otherwise makes it a wave of its own.
 */
async function checkParent(
  parentWaveId: string,
  principalId: Hex,
  signal?: AbortSignal
): Promise<void> {
  const parent = await resolveWave(parentWaveId, signal).catch(
    (error: unknown) => {
      if (error instanceof ChainOperationError && error.reason === "rejected") {
        return refuse(PARENT_NOT_ON_CHAIN);
      }
      throw error;
    }
  );
  if (parent.status !== "open") {
    refuse(PARENT_CLOSED);
  }
  const rights = await wavesGateway.getWaveRights(
    parent.waveId,
    principalId,
    signal
  );
  if (rights === null) {
    refuse(RIGHTS_UNKNOWN);
  }
  if (rights?.isManager !== true) {
    refuse(NOT_PARENT_MANAGER);
  }
}

const descriptionParts = (
  description: ChainWaveCreateInput["description"]
): WaveDocumentPart[] =>
  description.parts.map((part) => ({
    content: part.content ?? null,
    media: part.media,
  }));

async function createChainWaveOnce(
  again: boolean,
  config: Config,
  wallet: Hex,
  input: ChainWaveCreateInput,
  signal?: AbortSignal
): Promise<ChainWaveCreateReceipt> {
  input.onStage?.("preparing");
  assertNotInDesktop(input.inDesktop);
  const walletId = lower(wallet);
  const waitingUntil = pendingUntil.get(walletId);
  if (waitingUntil !== undefined && waitingUntil > Date.now()) {
    refuse(LAST_WAVE_PENDING);
  }
  checkedWaveName(input.name);
  assertPlainDescription(input.description);
  if (input.parentWaveId !== null && input.parentIsSubwave === true) {
    refuse(PARENT_IS_SUBWAVE);
  }
  // Before any read, and before the document is stored.
  await assertGatewayReady(signal, { signed: again });
  const creator = await identityOfWallet(wallet, signal);
  const [readGroup, chatGroup, adminGroup] = await Promise.all([
    chainGroupFor("read", input.groups.read, signal),
    input.chatEnabled
      ? chainGroupFor("post", input.groups.post, signal)
      : Promise.resolve(null),
    chainGroupFor("admin", input.groups.admin, signal),
  ]);
  // With chat off the wave's post group is its admin group, as the import
  // gave the waves it brought in; turning chat on later opens it to them.
  const postGroup = chatGroup ?? adminGroup;
  if (input.parentWaveId !== null) {
    await checkParent(input.parentWaveId, creator.principalId, signal);
  }
  const document = newWaveDocument({
    name: input.name,
    picture: input.picture,
    description: descriptionParts(input.description),
    chatEnabled: input.chatEnabled,
    linksDisabled: input.linksDisabled,
    adminDropDeletionEnabled: input.adminDropDeletionEnabled,
    parentWave: input.parentWaveId,
    metadata: input.metadata,
    createdAt: Date.now(),
  });
  await storeDoc(document.bytes, signal);
  const sent = await sendWalletWrite(
    (actor) =>
      waveCreate(creator.principalId, actor, {
        readGroup,
        postGroup,
        adminGroup,
        metadataCid: document.cid,
      }),
    walletSigning(config, wallet),
    {
      pending: (_txId, expiresAt) => {
        pendingUntil.set(walletId, expiresAt ?? Date.now() + DRAFT_VALID_MS);
        return new ChainEntryPendingError(WAVE_PENDING, null);
      },
      onStage: input.onStage,
      signal,
      // A subwave belongs to its parent; a new wave to no wave yet.
      about: { scope: input.parentWaveId },
    }
  );
  pendingUntil.delete(walletId);
  return {
    waveId: createdWaveId(sent.txId),
    txId: sent.txId,
    metadataCid: document.cid,
  };
}

/**
 * Makes a chat wave, or a subwave of `parentWaveId`, as the connected
 * wallet's identity. Before the wallet prompt it refuses what WAVE_CREATE
 * would: a group the chain doesn't hold, an admin group that lets everyone
 * in, and for a subwave a parent that isn't on the 6529 Network, is
 * closed, is itself a subwave, or that the identity doesn't manage. In 6529
 * Desktop, whose wallet forwarding doesn't list the operation, it stops
 * before anything is read or signed. While this wallet's last new wave is
 * sent with no block holding it, it refuses another.
 */
export function createChainWave(
  config: Config,
  wallet: Hex,
  input: ChainWaveCreateInput,
  signal?: AbortSignal
): Promise<ChainWaveCreateReceipt> {
  return withNonceRedraft((again) =>
    createChainWaveOnce(again, config, wallet, input, signal)
  );
}
