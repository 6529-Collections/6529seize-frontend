import type { Hex } from "viem";
import type { Config } from "wagmi";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docBytes, storeDoc } from "./docs";
import { isGroupMember } from "./entryGateway";
import {
  ChainEntryPendingError,
  sendWalletWrite,
  type ChainEntryStage,
} from "./entryWriters";
import type { ChainWave } from "./gateway";
import { isChainId, resolveGroup, resolveWave } from "./ids";
import { chainGroupIdOf } from "./groupIds";
import { groupPredicateMode } from "./groupPredicateMode";
import { WaveSettingsRefusal } from "./settingsRefusal";
import { wavePolicyReplace, type ChainGroupRef } from "./settingsOps";
import { assertGatewayReady, identityOfWallet, walletSigning } from "./signing";
import {
  editWaveDocument,
  readWaveDocument,
  type WaveDocumentEdit,
} from "./waveDocument";

/**
 * A moved wave's settings on the 6529 Network: who may change them, and the
 * change itself, a WAVE_POLICY_REPLACE at the wave's scope with a new wave
 * document. The wallet signs; the chain takes it only from the wave's
 * manager (P40 5.4, P61 1.15): its controller, a member of its admin group
 * (not a group of everyone), or a live ADMIN role. Only the controller may
 * change the admin group (P61 1.15, WAVE_POLICY_REPLACE check 3). A refusal
 * in a block still costs the fee, so every check runs before the wallet is
 * asked.
 */

/** The wave as a settings change reads it: its groups and its document. */
interface ChainWaveHub {
  readonly waveId: Hex;
  readonly version: number;
  readonly controller: Hex;
  readonly status: "open" | "closed";
  readonly readGroup: ChainGroupRef;
  readonly postGroup: ChainGroupRef;
  readonly adminGroup: ChainGroupRef;
  /** The wave document's CID, or null when the wave has none. */
  readonly metadataCid: Hex | null;
}

/** Who the connected wallet is to the wave on the 6529 Network. */
interface ChainWaveManager {
  readonly principalId: Hex;
  /** The wave's controller: the only one who may change its admin group. */
  readonly controller: boolean;
  /** May sign the wave's settings; null when the gateway can't say. */
  readonly manager: boolean | null;
}

const HEAD = { at: "head" } as const;
const ZERO_ID = /^0x0{64}$/i;
const ZERO_GROUP_ID: Hex = `0x${"0".repeat(64)}`;
const CID_BYTES = /^0x01[0-9a-f]{70,72}$/i;
const lower = (value: string): string => value.toLowerCase();

const SETTINGS_PENDING =
  "Your change was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you change it again.";
const UNREADABLE_WAVE =
  "The 6529 Network gateway answered with a wave this site can't read. Nothing was signed.";

function groupRefOf(value: unknown): ChainGroupRef {
  const ref = value as {
    readonly groupId?: unknown;
    readonly version?: unknown;
  };
  if (
    typeof value !== "object" ||
    value === null ||
    typeof ref.groupId !== "string" ||
    !isChainId(ref.groupId) ||
    typeof ref.version !== "number" ||
    !Number.isInteger(ref.version) ||
    ref.version < 0
  ) {
    throw new ChainOperationError("draft_mismatch", UNREADABLE_WAVE);
  }
  return { groupId: lower(ref.groupId) as Hex, version: ref.version };
}

/** The gateway's wave with the fields ChainWave doesn't type, checked. */
function hubOf(wave: ChainWave): ChainWaveHub {
  const raw = wave as unknown as Readonly<Record<string, unknown>>;
  const cid = raw["metadataCid"];
  if (
    !Number.isInteger(wave.version) ||
    wave.version < 1 ||
    !isChainId(wave.controller) ||
    (cid !== null &&
      cid !== undefined &&
      cid !== "0x" &&
      (typeof cid !== "string" || !CID_BYTES.test(cid)))
  ) {
    throw new ChainOperationError("draft_mismatch", UNREADABLE_WAVE);
  }
  return {
    waveId: lower(wave.waveId) as Hex,
    version: wave.version,
    controller: lower(wave.controller) as Hex,
    status: wave.status,
    readGroup: groupRefOf(raw["readGroup"]),
    postGroup: groupRefOf(raw["postGroup"]),
    adminGroup: groupRefOf(raw["adminGroup"]),
    metadataCid:
      typeof cid === "string" && CID_BYTES.test(cid)
        ? (lower(cid) as Hex)
        : null,
  };
}

/**
 * Whether the admin group is one of everyone (every clause holds and there
 * is none): the chain gives no one manager rights through it. Null when the
 * gateway can't say, or the wave pins a version other than the current one.
 */
async function isGroupOfEveryone(
  ref: ChainGroupRef,
  signal?: AbortSignal
): Promise<boolean | null> {
  const group = await chainGatewayGet<{
    readonly groupId?: string;
    readonly version?: number;
    readonly definition?: {
      readonly predicateMode?: string | number;
      readonly clauses?: readonly unknown[];
    };
  } | null>(`/v1/groups/${ref.groupId}`, {
    signal,
    query: HEAD,
    nullOn404: true,
  }).catch(() => null);
  if (
    group === null ||
    lower(group.groupId ?? "") !== ref.groupId ||
    (ref.version !== 0 && ref.version !== group.version) ||
    !Array.isArray(group.definition?.clauses)
  ) {
    return null;
  }
  const mode = groupPredicateMode(group.definition.predicateMode);
  if (
    mode === null ||
    (mode === "list_only" && group.definition.clauses.length > 0)
  )
    return null;
  return mode === "all_clauses" && group.definition.clauses.length === 0;
}

/**
 * Whether `principalId` may sign the wave's settings. A RoleGrant ADMIN
 * isn't read: no wave holds one that this site knows of (imported waves
 * carry none, and this site writes none), so someone holding only such a
 * grant finds the editors closed rather than open on a guess.
 */
async function managerOf(
  wave: ChainWaveHub,
  principalId: Hex,
  signal?: AbortSignal
): Promise<ChainWaveManager> {
  const controller = wave.controller === lower(principalId);
  if (controller || ZERO_ID.test(wave.adminGroup.groupId)) {
    return { principalId, controller, manager: controller };
  }
  const [member, everyone] = await Promise.all([
    isGroupMember(wave.adminGroup, principalId, signal),
    isGroupOfEveryone(wave.adminGroup, signal),
  ]);
  let manager: boolean | null = null;
  if (member === false || everyone === true) {
    manager = false;
  } else if (member === true && everyone === false) {
    manager = true;
  }
  return { principalId, controller, manager };
}

/**
 * Who the wallet is to a 6529.io wave on the 6529 Network: its identity,
 * whether it controls the wave, and whether it may sign its settings.
 * Null when the wallet has no identity there; refuses a wave that isn't on
 * the 6529 Network or is closed.
 */
export async function chainWaveManager(
  waveId: string,
  wallet: Hex,
  signal?: AbortSignal
): Promise<ChainWaveManager | null> {
  const identity = await chainGateway.getIdentityByWallet(wallet, signal);
  if (!identity) {
    return null;
  }
  const wave = hubOf(await resolveWave(waveId, signal));
  if (wave.status !== "open") {
    return {
      principalId: identity.principalId,
      controller: false,
      manager: false,
    };
  }
  return managerOf(wave, identity.principalId, signal);
}

const sameRef = (a: ChainGroupRef, b: ChainGroupRef): boolean =>
  a.groupId === b.groupId && a.version === b.version;

/**
 * What 6529.io itself says of the wave, to check the 6529 Network's answer
 * against before anything is signed: the wave's 6529.io id when it is an
 * imported wave's (a UUID, which its document carries as `legacy_id`), and
 * each group's 6529.io id, or null when the group is open to everyone. The
 * chat group is undefined while chat is off, when the import may have
 * given the wave a post group 6529.io has no row of: it isn't checked.
 */
export interface WaveOn6529io {
  readonly legacyId: string | null;
  readonly readGroup: string | null;
  readonly postGroup: string | null | undefined;
  readonly adminGroup: string | null;
}

const MISMATCH =
  "The 6529 Network's record of this wave doesn't match 6529.io's, so nothing was signed. Reload the page and try again.";

/**
 * Whether the group the gateway reports is the one 6529.io names: open on
 * both sides, or set on both with the chain id derived from 6529.io's id
 * (`groupIds.ts`); and not pinned to a version, which 6529.io has no row
 * of and this site never writes.
 */
function sameGroup(ref: ChainGroupRef, on6529io: string | null): boolean {
  if (ref.version !== 0) {
    return false;
  }
  if (on6529io === null) {
    return ZERO_ID.test(ref.groupId);
  }
  return ref.groupId === chainGroupIdOf(on6529io);
}

/**
 * Refuses a wave or document that doesn't match 6529.io's own wave: a group
 * that isn't the one 6529.io names (open where 6529.io has one set, the
 * reverse, another group, or a pinned one), and, for a wave imported from
 * 6529.io, another wave's document. Signed as the gateway reports them: the
 * document's other fields (a made-up document with the right `legacy_id`
 * passes, and a wave made on the chain has no `legacy_id` to check), and
 * the chat group while chat is off, which 6529.io has no row of.
 */
function assertMatches(
  wave: ChainWaveHub,
  doc: Readonly<Record<string, unknown>>,
  on6529io: WaveOn6529io
): void {
  const legacyId = doc["legacy_id"];
  const ok =
    (on6529io.legacyId === null ||
      (typeof legacyId === "string" &&
        lower(legacyId) === lower(on6529io.legacyId))) &&
    sameGroup(wave.readGroup, on6529io.readGroup) &&
    (on6529io.postGroup === undefined ||
      sameGroup(wave.postGroup, on6529io.postGroup)) &&
    sameGroup(wave.adminGroup, on6529io.adminGroup);
  if (!ok) {
    throw new WaveSettingsRefusal("mismatch", MISMATCH);
  }
}

export interface ChainWaveSettingsReceipt {
  /** False when the edit changed nothing, so nothing was sent. */
  readonly changed: boolean;
  readonly txId: Hex | null;
  readonly metadataCid: Hex | null;
}

/**
 * Changes a moved wave's document fields (name, chat settings, admin post
 * deletion): reads the wave and its document (checked against its CID, and
 * both against 6529.io's own wave: its id and which groups are set),
 * applies the edit and keeps the new document in the gateway's store, then
 * sends WAVE_POLICY_REPLACE with the wave's groups unchanged, against the
 * wave read just before the draft. Returns once a block holds it; 6529.io
 * shows it once its mirror has copied it.
 */
export async function writeChainWaveSettings(
  config: Config,
  wallet: Hex,
  input: {
    readonly waveId: string;
    readonly edit: WaveDocumentEdit;
    readonly on6529io: WaveOn6529io;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  },
  signal?: AbortSignal
): Promise<ChainWaveSettingsReceipt> {
  input.onStage?.("preparing");
  // Before any read, and before the new settings document is stored.
  await assertGatewayReady(signal);
  const identity = await identityOfWallet(wallet, signal);
  const wave = hubOf(await resolveWave(input.waveId, signal));
  if (wave.status !== "open") {
    throw new WaveSettingsRefusal("closed", "This wave is closed.");
  }
  const { manager } = await managerOf(wave, identity.principalId, signal);
  if (manager === null) {
    throw new WaveSettingsRefusal(
      "unconfirmed",
      "The 6529 Network couldn't confirm that you can change this wave's settings. Try again in a minute."
    );
  }
  if (!manager) {
    throw new WaveSettingsRefusal(
      "notManager",
      "This site lets this wave's controller and the members of its admin group on the 6529 Network change its settings."
    );
  }
  if (wave.metadataCid === null) {
    throw new WaveSettingsRefusal(
      "noDocument",
      "This wave has no document on the 6529 Network for this site to change."
    );
  }
  const doc = readWaveDocument(
    await chainGateway.getDoc(wave.metadataCid, signal),
    wave.metadataCid
  );
  assertMatches(wave, doc, input.on6529io);
  const next = editWaveDocument(doc, input.edit);
  if (next === null) {
    return { changed: false, txId: null, metadataCid: wave.metadataCid };
  }
  const metadataCid = await storeDoc(docBytes(next), signal);
  // Another manager's change since the first read would be replaced
  // without being seen: stop instead, so the page shows it first.
  const current = hubOf(await resolveWave(input.waveId, signal));
  if (
    current.version !== wave.version ||
    current.metadataCid !== wave.metadataCid ||
    !sameRef(current.readGroup, wave.readGroup) ||
    !sameRef(current.postGroup, wave.postGroup) ||
    !sameRef(current.adminGroup, wave.adminGroup)
  ) {
    throw new WaveSettingsRefusal(
      "stale",
      "This wave's settings changed on the 6529 Network just now. Check them and try again."
    );
  }
  const draft = await sendWalletWrite(
    (actor) =>
      wavePolicyReplace(identity.principalId, actor, {
        waveId: current.waveId,
        expectedVersion: current.version,
        readGroup: current.readGroup,
        postGroup: current.postGroup,
        adminGroup: current.adminGroup,
        metadataCid,
      }),
    walletSigning(config, wallet),
    {
      pending: () => new ChainEntryPendingError(SETTINGS_PENDING, null),
      onStage: input.onStage,
      signal,
      about: { scope: input.waveId },
    }
  );
  return { changed: true, txId: draft.txId, metadataCid };
}

/** Which of a moved wave's groups a change sets. */
export type ChainWaveGroupRole = "read" | "post" | "admin";

/** A wave's groups after a change: `roles` set to `group`. */
const withGroup = (
  wave: ChainWaveHub,
  roles: readonly ChainWaveGroupRole[],
  group: ChainGroupRef
) => ({
  readGroup: roles.includes("read") ? group : wave.readGroup,
  postGroup: roles.includes("post") ? group : wave.postGroup,
  adminGroup: roles.includes("admin") ? group : wave.adminGroup,
});

/**
 * Changes which group a moved wave uses for reading, posting or managing:
 * WAVE_POLICY_REPLACE with those groups set and the document unchanged.
 * `groupId` is 6529.io's id of the group, or its chain id, or null for
 * none (everyone may read or post; nobody manages through a group). The
 * wave follows the group's current version, as every group 6529.io sets.
 * Checks what the chain would refuse before the wallet is asked: a
 * closed wave, a signer who isn't a manager, an admin group change by
 * anyone but the controller (WAVE_POLICY_REPLACE check 3), and a group
 * that isn't on the 6529 Network (0x2401). Returns once a block holds it.
 */
export async function writeChainWaveGroup(
  config: Config,
  wallet: Hex,
  input: {
    readonly waveId: string;
    readonly roles: readonly ChainWaveGroupRole[];
    readonly groupId: string | null;
    readonly on6529io: WaveOn6529io;
    /**
     * Desktop reviews one group change: limit chat to the wave's existing
     * admin group. Other group changes stop before any read.
     */
    readonly inDesktop?: boolean | undefined;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  },
  signal?: AbortSignal
): Promise<ChainWaveSettingsReceipt> {
  const onlyAdminChat =
    input.roles.length === 1 &&
    input.roles[0] === "post" &&
    input.groupId !== null &&
    input.groupId === input.on6529io.adminGroup &&
    input.on6529io.postGroup !== undefined &&
    input.groupId !== input.on6529io.postGroup;
  if (input.inDesktop === true && !onlyAdminChat) {
    throw new WaveSettingsRefusal(
      "inDesktop",
      "Desktop cannot review this group change. Open the Wave on 6529.io in your browser."
    );
  }
  input.onStage?.("preparing");
  // Before any read.
  await assertGatewayReady(signal);
  const identity = await identityOfWallet(wallet, signal);
  const wave = hubOf(await resolveWave(input.waveId, signal));
  if (wave.status !== "open") {
    throw new WaveSettingsRefusal("closed", "This wave is closed.");
  }
  const { manager, controller } = await managerOf(
    wave,
    identity.principalId,
    signal
  );
  if (manager === null) {
    throw new WaveSettingsRefusal(
      "unconfirmed",
      "The 6529 Network couldn't confirm that you can change this wave's settings. Try again in a minute."
    );
  }
  if (!manager) {
    throw new WaveSettingsRefusal(
      "notManager",
      "This site lets this wave's controller and the members of its admin group on the 6529 Network change its settings."
    );
  }
  if (input.roles.includes("admin") && !controller) {
    throw new WaveSettingsRefusal(
      "notController",
      "Only this wave's controller on the 6529 Network can change its admin group."
    );
  }
  if (wave.metadataCid === null) {
    throw new WaveSettingsRefusal(
      "noDocument",
      "This wave has no document on the 6529 Network for this site to change."
    );
  }
  const doc = readWaveDocument(
    await chainGateway.getDoc(wave.metadataCid, signal),
    wave.metadataCid
  );
  assertMatches(wave, doc, input.on6529io);
  let group: ChainGroupRef = { groupId: ZERO_GROUP_ID, version: 0 };
  if (input.groupId !== null) {
    const found = await resolveGroup(
      chainGroupIdOf(input.groupId),
      signal
    ).catch((error: unknown) => {
      // Not found is the one answer that names the group; any other
      // failure is the gateway's, and says so.
      if (error instanceof ChainOperationError && error.reason === "rejected") {
        throw new WaveSettingsRefusal(
          "groupNotOnChain",
          "That group isn't on the 6529 Network, so a wave there can't use it."
        );
      }
      throw error;
    });
    group = { groupId: lower(found.groupId) as Hex, version: 0 };
  }
  if (
    input.inDesktop === true &&
    (ZERO_ID.test(group.groupId) ||
      !sameRef(group, wave.adminGroup) ||
      wave.postGroup.version !== 0 ||
      doc["chat"] === null ||
      typeof doc["chat"] !== "object" ||
      !("enabled" in doc["chat"]) ||
      doc["chat"].enabled !== true)
  ) {
    throw new WaveSettingsRefusal("adminChatScope", MISMATCH);
  }
  // Zero clauses under ALL_CLAUSES grant no admin rights but would let
  // everyone post. Check that distinction even for the wave controller.
  if (
    input.roles.includes("post") &&
    input.groupId !== null &&
    group.groupId === wave.adminGroup.groupId &&
    (await isGroupOfEveryone(group, signal)) !== false
  ) {
    throw new WaveSettingsRefusal(
      "adminChatScope",
      "The Network could not confirm a restricted admin group for chat."
    );
  }
  const groups = withGroup(wave, input.roles, group);
  if (
    sameRef(groups.readGroup, wave.readGroup) &&
    sameRef(groups.postGroup, wave.postGroup) &&
    sameRef(groups.adminGroup, wave.adminGroup)
  ) {
    return { changed: false, txId: null, metadataCid: wave.metadataCid };
  }
  // Another manager's change since the first read would be replaced
  // without being seen: stop instead, so the page shows it first.
  const current = hubOf(await resolveWave(input.waveId, signal));
  if (
    current.version !== wave.version ||
    current.metadataCid !== wave.metadataCid ||
    !sameRef(current.readGroup, wave.readGroup) ||
    !sameRef(current.postGroup, wave.postGroup) ||
    !sameRef(current.adminGroup, wave.adminGroup)
  ) {
    throw new WaveSettingsRefusal(
      "stale",
      "This wave's settings changed on the 6529 Network just now. Check them and try again."
    );
  }
  const metadataCid = wave.metadataCid;
  const draft = await sendWalletWrite(
    (actor) =>
      wavePolicyReplace(identity.principalId, actor, {
        waveId: current.waveId,
        expectedVersion: current.version,
        ...groups,
        metadataCid,
      }),
    walletSigning(config, wallet),
    {
      pending: () => new ChainEntryPendingError(SETTINGS_PENDING, null),
      onStage: input.onStage,
      signal,
      about: { scope: input.waveId },
    }
  );
  return { changed: true, txId: draft.txId, metadataCid };
}
