import type { Hex } from "viem";
import type { Config } from "wagmi";
import { desktopWalletSignsNetwork } from "@/services/desktop/desktopBrowserWallet";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  ChainNonceGoneError,
  ChainOperationError,
  isRefusedNotFinal,
  withNonceRedraft,
} from "@/lib/chain-identity/operation";
import { storeDoc } from "./docs";
import {
  ChainEntryPendingError,
  sendWalletWrite,
  type ChainEntryStage,
} from "./entryWriters";
import { type ChainWave, wavesGateway } from "./gateway";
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
 * checks what the chain would refuse before anything is uploaded or
 * signed, since a refusal in a block still takes its fee. Only then does it
 * upload the picture and media, and keep the wave's document in the
 * gateway's document store before the wallet signs. It returns once a block
 * holds the write; its block is then followed until final (inBlockWatch.ts).
 * 6529.io shows the wave once its mirror has copied it.
 */

const DESKTOP_UPDATE_REQUIRED =
  "This version of 6529 Desktop can't sign a new wave. Update 6529 Desktop or open 6529.io in your browser.";
const PARENT_NOT_ON_CHAIN =
  "This wave isn't on the 6529 Network, so a subwave can't be made in it here.";
const PARENT_CLOSED = "This wave is closed, so it can't get a new subwave.";
const PARENT_IS_SUBWAVE = "A subwave can't have subwaves of its own.";
const CHAT_OFF_NO_ADMIN =
  "To turn chat off, choose an admin group. Or keep chat on.";
const NOT_PARENT_MANAGER =
  "Only this wave's managers on the 6529 Network can add a subwave to it.";
const RIGHTS_UNKNOWN =
  "The 6529 Network couldn't confirm that you manage this wave. Try again in a minute.";
const WAVE_PENDING =
  "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again.";
const LAST_WAVE_PENDING =
  "Your last new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you make another.";
const LAST_WAVE_MADE =
  "Your last new wave is made, so nothing was signed. Open it, or press Create again to make another.";

/**
 * A new wave sent to the 6529 Network that no block holds yet, with its
 * transaction, so the page can link to it. It stays a
 * ChainEntryPendingError, the "timeout" every caller already reads; only
 * its name, for logs, is its own, so a check of
 * `name === "ChainEntryPendingError"` doesn't match it; only Create Wave
 * reads it, with `instanceof`.
 */
export class WavePendingError extends ChainEntryPendingError {
  constructor(
    message: string,
    readonly txId: Hex
  ) {
    super(message, null);
    this.name = "WavePendingError";
  }
}

/**
 * Said at Create when this wallet's last new wave has since landed:
 * nothing was signed this time, and the page offers to open that wave.
 */
export class LastWaveMadeError extends ChainOperationError {
  constructor(readonly waveId: Hex) {
    super("rejected", LAST_WAVE_MADE);
    this.name = "LastWaveMadeError";
  }
}

/** Which of the wave's groups, as its sentences name it. */
type WaveGroupRole = "read" | "post" | "admin";

const ROLE_WORDS: Readonly<Record<WaveGroupRole, string>> = {
  read: "who can see this wave",
  post: "who can post in this wave",
  admin: "who manages this wave",
};

/**
 * What to do about a group the wave can't use. Subwaves inherit the parent’s
 * admin group if empty. With chat off, every wave needs an admin group.
 */
const nextStep = (role: WaveGroupRole, adminRequired: boolean): string => {
  if (role !== "admin") {
    return "Choose a Network group that matches your access rules.";
  }
  return adminRequired
    ? "Choose another group."
    : "Choose another group, or leave it empty so only you manage the wave.";
};

const groupMissing = (role: WaveGroupRole, adminRequired: boolean): string =>
  `The group for ${ROLE_WORDS[role]} isn't on the 6529 Network yet, so a new wave can't use it. ${nextStep(role, adminRequired)}`;

const adminEveryone = (adminRequired: boolean): string =>
  `The wave's admin group lets everyone in, so it can't manage a wave. ${nextStep("admin", adminRequired)}`;

const lower = (value: string): string => value.toLowerCase();

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

/**
 * One create per wallet per tab, from preparation through signature. Once
 * signed, the transaction stays guarded until listed or known to be lost.
 */
const creating = new Set<string>();
const pendingWaves = new Map<
  string,
  { readonly txId: Hex; readonly until: number }
>();

/** Desktop must support the same signing requests as this website. */
export function desktopWaveUnavailable(
  inDesktop: boolean | undefined
): boolean {
  return inDesktop === true && !desktopWalletSignsNetwork();
}

/** A late listing must never release a newer transaction. */
export function waveListed(waveId: string): void {
  for (const [wallet, pending] of pendingWaves) {
    if (createdWaveId(pending.txId) === waveId) {
      pendingWaves.delete(wallet);
      return;
    }
  }
}

/** For tests: forgets every wave still waiting for a block or listing. */
export function forgetPendingWaves(): void {
  pendingWaves.clear();
}

/**
 * A block can hold a wave before the site lists it. Keep checking until
 * listing, refusal or expiry. Expiry requires both a missing transaction
 * and the node's finalized time. This computer's clock can run ahead.
 */
async function assertNoWavePending(
  walletId: string,
  signal?: AbortSignal
): Promise<void> {
  const last = pendingWaves.get(walletId);
  if (last === undefined) {
    return;
  }
  const { tx, heights } = await chainGateway.readTx(last.txId, signal);
  // A refusal can reverse if its block falls off the chain.
  if (tx?.status === "failed" && tx.final === false) {
    throw new WavePendingError(LAST_WAVE_PENDING, last.txId);
  }
  if (tx?.status === "in_block" || tx?.status === "final") {
    if (tx.result === undefined || Number(tx.result.code) === 0) {
      throw new LastWaveMadeError(createdWaveId(last.txId));
    }
    if (tx.status === "in_block" && tx.final !== true) {
      throw new WavePendingError(LAST_WAVE_PENDING, last.txId);
    }
    pendingWaves.delete(walletId);
    return;
  }
  const pastExpiry =
    tx === null &&
    heights.finalizedTime !== null &&
    heights.finalizedTime >= last.until;
  if (tx?.status === "failed" || pastExpiry) {
    pendingWaves.delete(walletId);
    return;
  }
  throw new WavePendingError(LAST_WAVE_PENDING, last.txId);
}

/**
 * The wave's groups, by 6529.io's group ids; null is no group: everyone
 * for `read` and `post`, only the creator for `admin`. `post` is the chat
 * group, used while chat is on. With chat off, `admin` posts, so it can't
 * be null.
 */
export interface NewWaveGroups {
  readonly read: string | null;
  readonly post: string | null;
  readonly admin: string | null;
}

/** The picture and description once their files are uploaded. */
export interface NewWaveContent {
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
}

export interface ChainWaveCreateInput {
  readonly name: string;
  /**
   * Uploads the picture and the description's media. Called once, after
   * every check, so nothing is uploaded for a wave that would be refused;
   * a redraft after a nonce clash reuses the first upload.
   */
  readonly content: () => Promise<NewWaveContent>;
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
  readonly beforeSubmit?:
    | ((txId: Hex, expiresAt: number | null) => void)
    | undefined;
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

interface CheckedGroup {
  readonly ref: ChainGroupRef;
  readonly open: boolean;
  readonly currentVersion: number;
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
  adminRequired: boolean,
  signal?: AbortSignal
): Promise<CheckedGroup> {
  if (groupId === null) {
    return { ref: NO_GROUP, open: true, currentVersion: 0 };
  }
  const chainId = chainGroupIdOf(groupId);
  const group = await chainGatewayGet<{
    readonly groupId?: string;
    readonly version?: number;
    readonly definition?: {
      readonly version?: number;
      readonly predicateMode?: string;
      readonly clauses?: readonly unknown[];
    };
  } | null>(`/v1/groups/${chainId}`, {
    signal,
    query: { at: "head" },
    nullOn404: true,
  });
  if (group === null) {
    return refuse(groupMissing(role, adminRequired));
  }
  if (typeof group.groupId !== "string" || lower(group.groupId) !== chainId) {
    // The page shows its own sentence for this reason.
    throw new ChainOperationError(
      "draft_mismatch",
      "The 6529 Network answered for another group."
    );
  }
  const mode = group.definition?.predicateMode;
  const clauses = group.definition?.clauses;
  if (
    !Array.isArray(clauses) ||
    (mode !== "all_clauses" && mode !== "list_only") ||
    (mode === "list_only" && clauses.length !== 0)
  ) {
    throw new ChainOperationError(
      "draft_mismatch",
      "The 6529 Network could not confirm the group’s access rules."
    );
  }
  const open = mode === "all_clauses" && clauses.length === 0;
  if (role === "admin" && open) {
    refuse(adminEveryone(adminRequired));
  }
  if (
    chainId === NO_GROUP.groupId ||
    !knownVersion(group.version) ||
    group.definition?.version !== group.version
  ) {
    return refuse(
      "The Network could not confirm the current group version. Refresh the group and review its rules."
    );
  }
  return {
    ref: { groupId: chainId, version: 0 },
    open,
    currentVersion: group.version,
  };
}

const knownVersion = (version: number | undefined): version is number =>
  version !== undefined &&
  Number.isInteger(version) &&
  version > 0 &&
  version <= 0xffffffff;

// A subwave can be listed without its parent. Both must follow the same
// live group when the parent restricts access. A pinned version or another
// group with similar rules today can have a different audience tomorrow.
function parentAccess(parent: ChainWave, read: CheckedGroup) {
  const group = parent.readGroup;
  if (group?.groupId === NO_GROUP.groupId && group.version === 0) {
    return null;
  }
  if (read.open) {
    refuse(
      "Choose an access group for this subwave. The Network could not confirm that its parent is public."
    );
  }
  if (
    group?.version !== 0 ||
    typeof group.groupId !== "string" ||
    lower(group.groupId) !== read.ref.groupId ||
    read.ref.groupId === NO_GROUP.groupId ||
    !knownVersion(parent.version) ||
    !knownVersion(parent.policyVersion)
  ) {
    return refuse(
      "Use the same current access group as the parent wave. Refresh the parent and check its rules. You can't create a subwave if the parent uses a fixed group version."
    );
  }
  return {
    wave: parent.version,
    policy: parent.policyVersion,
  };
}

/**
 * The parent of a new subwave on the 6529 Network: open, and managed by
 * `principalId` by the chain's own rule. The mirror gives the subwave its
 * parent only then, and otherwise makes it a wave of its own.
 */
async function checkParent(
  parentWaveId: string,
  principalId: Hex,
  read: CheckedGroup,
  signal?: AbortSignal
) {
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
  const access = parentAccess(parent, read);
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
  return access;
}

async function recheckGroup(
  role: WaveGroupRole,
  approved: CheckedGroup,
  adminRequired: boolean,
  signal?: AbortSignal
) {
  if (approved.ref === NO_GROUP) return;
  const current = await chainGroupFor(
    role,
    approved.ref.groupId,
    adminRequired,
    signal
  );
  if (
    current.currentVersion !== approved.currentVersion ||
    current.open !== approved.open
  ) {
    refuse(
      "Access changed while you were creating this wave. Review the selected groups before trying again."
    );
  }
}

async function prepareAccess(
  parentId: string | null,
  principal: Hex,
  groups: {
    readonly read: CheckedGroup;
    readonly chat: CheckedGroup | null;
    readonly admin: CheckedGroup;
  },
  signal?: AbortSignal
) {
  const { read, chat, admin } = groups;
  const subwave = parentId !== null;
  if (
    !subwave &&
    read.ref === NO_GROUP &&
    (chat === null || chat.ref === NO_GROUP) &&
    admin.ref === NO_GROUP
  ) {
    return undefined;
  }
  const initial = subwave
    ? await checkParent(parentId, principal, read, signal)
    : null;
  return async () => {
    await assertGatewayReady(signal);
    // Chat off uses the admin group for posting. Verify only the groups
    // actually in the draft, even when the parent has no restrictions.
    await Promise.all([
      recheckGroup("read", read, subwave, signal),
      chat && recheckGroup("post", chat, subwave, signal),
      recheckGroup("admin", admin, subwave || chat === null, signal),
    ]);
    if (!subwave) return;
    const latest = await checkParent(parentId, principal, read, signal);
    if (initial?.wave !== latest?.wave || initial?.policy !== latest?.policy) {
      refuse(
        "Access changed while you were creating this subwave. Refresh the parent wave and check its group before trying again."
      );
    }
  };
}

const descriptionParts = (
  description: NewWaveContent["description"]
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
  if (desktopWaveUnavailable(input.inDesktop)) {
    refuse(DESKTOP_UPDATE_REQUIRED);
  }
  const walletId = lower(wallet);
  checkedWaveName(input.name);
  const subwave = input.parentWaveId !== null;
  if (subwave && input.parentIsSubwave === true) {
    refuse(PARENT_IS_SUBWAVE);
  }
  // With chat off the post group is the admin group. With no admin group
  // it would be the zero group, which the chain reads as anyone for
  // posting (isMember, P61 1.15). The import kept such waves on 6529.io.
  if (!input.chatEnabled && input.groups.admin === null) {
    refuse(CHAT_OFF_NO_ADMIN);
  }
  // Before any read or upload, and before the document is stored.
  await assertGatewayReady(signal, { signed: again });
  await assertNoWavePending(walletId, signal);
  const creator = await identityOfWallet(wallet, signal);
  const [read, chat, admin] = await Promise.all([
    chainGroupFor("read", input.groups.read, subwave, signal),
    input.chatEnabled
      ? chainGroupFor("post", input.groups.post, subwave, signal)
      : Promise.resolve(null),
    chainGroupFor(
      "admin",
      input.groups.admin,
      subwave || !input.chatEnabled,
      signal
    ),
  ]);
  // With chat off the wave's post group is its admin group, as the import
  // gave the waves it brought in; turning chat on later opens it to them.
  // Chat off with no admin group was refused above.
  const readGroup = read.ref;
  const adminGroup = admin.ref;
  const postGroup = chat?.ref ?? adminGroup;
  const beforeSign = await prepareAccess(
    input.parentWaveId,
    creator.principalId,
    { read, chat, admin },
    signal
  );
  // Every check has passed: only now are the picture and media uploaded.
  const content = await input.content();
  assertPlainDescription(content.description);
  const document = newWaveDocument({
    name: input.name,
    picture: content.picture,
    description: descriptionParts(content.description),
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
      beforeSign,
      beforeSubmit: input.beforeSubmit,
      onSigned: (txId, expiresAt) => {
        // A draft that gives no end gets none, not one from this computer's
        // clock. A block, the chain's refusal or a reload ends the wait.
        pendingWaves.set(walletId, {
          txId,
          until: expiresAt ?? Number.POSITIVE_INFINITY,
        });
      },
      pending: (txId) => new WavePendingError(WAVE_PENDING, txId),
      onStage: input.onStage,
      signal,
      // A subwave belongs to its parent; a new wave to no wave yet.
      about: { scope: input.parentWaveId },
    }
  ).catch((error: unknown) => {
    if (
      error instanceof ChainNonceGoneError ||
      (error instanceof ChainOperationError &&
        error.reason === "failed" &&
        !isRefusedNotFinal(error))
    ) {
      pendingWaves.delete(walletId);
    }
    throw error;
  });
  pendingWaves.set(walletId, {
    txId: sent.txId,
    until: draftExpiresAt(sent) ?? Number.POSITIVE_INFINITY,
  });
  return {
    waveId: createdWaveId(sent.txId),
    txId: sent.txId,
    metadataCid: document.cid,
  };
}

/** `make`, run at most once: later calls get the first call's promise. */
function once<T>(make: () => Promise<T>): () => Promise<T> {
  let made: Promise<T> | null = null;
  return () => {
    made ??= make();
    return made;
  };
}

/**
 * Makes a chat wave, or a subwave of `parentWaveId`, as the connected
 * wallet's identity. Before any upload and the wallet prompt it refuses
 * what WAVE_CREATE would: a group the chain doesn't hold, an admin group
 * that lets everyone in, and for a subwave a parent that isn't on the 6529
 * Network, is closed, is itself a subwave, or that the identity doesn't
 * manage. It also refuses chat off with no admin group, whose post group
 * would let anyone post, before anything is read. Older Desktop versions
 * stop before any upload. While this wallet's last new wave may still land,
 * it refuses another.
 */
export async function createChainWave(
  config: Config,
  wallet: Hex,
  input: ChainWaveCreateInput,
  signal?: AbortSignal
): Promise<ChainWaveCreateReceipt> {
  const key = lower(wallet);
  if (creating.has(key)) {
    throw new ChainOperationError(
      "timeout",
      "This wallet is already creating a wave. Wait for it to finish."
    );
  }
  creating.add(key);
  try {
    const content = once(input.content);
    return await withNonceRedraft((again) =>
      createChainWaveOnce(again, config, wallet, { ...input, content }, signal)
    );
  } finally {
    creating.delete(key);
  }
}
