import type { Hex } from "viem";
import type { Config } from "wagmi";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import { findChainIdentity } from "@/lib/chain-identity/ratings";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { objectId, ObjectKind } from "@/lib/chain/codec/ids";
import {
  DocClass,
  docBytes,
  docCid as documentCid,
  docCommitment,
  freshDocNonce,
  storeDoc,
} from "./docs";
import {
  ChainEntryPendingError,
  sendWalletWrite,
  type ChainEntryStage,
} from "./entryWriters";
import { wavesGateway } from "./gateway";
import { groupDefinitionOf, repRaterOf } from "./groupDefinition";
import { chainGroupIdOf } from "./groupIds";
import {
  groupCreate,
  groupReplace,
  type ChainGroupDefinition,
} from "./groupOps";
import { sameGroupForm } from "./groupRecordForm";
import { resolveGroup } from "./ids";
import { assertGatewayReady, identityOfWallet, walletSigning } from "./signing";

/**
 * Groups on the 6529 Network from 6529.io's group form: GROUP_CREATE for a
 * new group, GROUP_REPLACE for a group's next version, both signed by the
 * connected wallet. What the chain would refuse is refused first, since a
 * refusal in a block still takes its fee: a form it can't carry
 * (groupDefinition.ts) before anything is read, then, at the head, a
 * signer with no identity, a rater with none, and for a replace a signer
 * who isn't the group's controller or a group whose list is stored, not
 * inline. The group's name and the form go in its description document
 * (docClass 6), kept in the gateway's document store, which defHash
 * commits to. 6529 Desktop's wallet forwarding doesn't list either
 * operation, so there they stop before anything is read or signed.
 */

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

const lower = (value: string): string => value.toLowerCase();

const IN_DESKTOP =
  "Groups on the 6529 Network can't be made or changed in 6529 Desktop yet. Nothing was signed. Open this page on 6529.io in your web browser to do it.";
const NO_NAME = "Give the group a name.";
const LONG_NAME = "A group's name can be at most 100 characters.";
const NO_RATER =
  "The person whose REP the group counts has no identity on the 6529 Network yet.";
const NOT_CONTROLLER =
  "Only the identity that controls this group on the 6529 Network can change it.";
const STORED_LIST =
  "This group lists more people than the 6529 Network holds in one change, so it can't be changed here yet.";
const GROUP_PENDING =
  "Your group was sent to the 6529 Network but isn't in a block yet. It can take a few minutes. Don't send it again until it shows.";
const UNCHANGED = "This group already is what you set, so nothing changed.";

/**
 * Whether `error` is the replace writer's refusal of a change that changes
 * nothing: nothing was stored or signed, so the page says it as news, not
 * as a failure.
 */
export const isGroupUnchanged = (error: unknown): boolean =>
  error instanceof ChainOperationError &&
  error.reason === "rejected" &&
  error.message === UNCHANGED;

/** The longest group name 6529.io takes. */
const MAX_NAME_LENGTH = 100;

/** A placeholder rater for the form check before any read. */
const SOME_RATER: Hex = `0x${"01".repeat(32)}`;

/**
 * The group's description document, version 1: what a GROUP_CREATE or
 * GROUP_REPLACE `defHash` commits to (docClass 6). Canonical JSON and a
 * newline, as every waves document (docs.ts). Fields:
 *   v          1
 *   kind       "group"
 *   nonce      the fresh 128-bit nonce, 0x and 32 hex digits; the
 *              commitment takes it followed by 16 zero bytes
 *   name       the group's name on 6529.io
 *   group      the form as 6529.io keeps it (ApiCreateGroup's `group`)
 *   author     the signer's principalId
 *   created_at when the author's browser made the document, ms
 */
export function groupDocument(input: {
  readonly nonceWord: Hex;
  readonly payload: ApiCreateGroup;
  readonly author: Hex;
  readonly createdAt: number;
}): { readonly bytes: Uint8Array; readonly cid: Hex; readonly defHash: Hex } {
  const bytes = docBytes({
    v: 1,
    kind: "group",
    nonce: lower(input.nonceWord.slice(0, 34)),
    name: input.payload.name.trim(),
    group: input.payload.group,
    author: lower(input.author),
    created_at: input.createdAt,
  });
  return {
    bytes,
    cid: documentCid(bytes),
    defHash: docCommitment(DocClass.GROUP, input.nonceWord, bytes),
  };
}

/** Refuses what no read can change: Desktop, the name and the form. */
function checkForm(payload: ApiCreateGroup, inDesktop: boolean | undefined) {
  if (inDesktop === true) {
    refuse(IN_DESKTOP);
  }
  const name = payload.name.trim();
  if (name === "") {
    refuse(NO_NAME);
  }
  if (name.length > MAX_NAME_LENGTH) {
    refuse(LONG_NAME);
  }
  groupDefinitionOf(payload.group, {
    isPrivate: payload.is_private,
    rater: repRaterOf(payload.group) === null ? null : SOME_RATER,
    defHash: null,
  });
}

/** The principal whose REP the form counts, or null when it names none. */
async function raterOf(
  payload: ApiCreateGroup,
  signal: AbortSignal | undefined
): Promise<Hex | null> {
  const named = repRaterOf(payload.group);
  if (named === null) {
    return null;
  }
  const identity = await findChainIdentity(
    /^0x[0-9a-f]{40}$/i.test(named)
      ? { handle: null, wallets: [named] }
      : { handle: named, wallets: [] },
    signal
  );
  return identity === null ? refuse(NO_RATER) : identity.principalId;
}

interface ChainGroupWriteInput {
  readonly payload: ApiCreateGroup;
  /** The wallet signs through 6529 Desktop's browser forwarding. */
  readonly inDesktop?: boolean | undefined;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
}

/** A group write a block holds. */
export interface ChainGroupReceipt {
  readonly groupId: Hex;
  readonly txId: Hex;
  /** Where the gateway's document store keeps the description. */
  readonly docCid: Hex;
}

/** The form's definition, with no description document yet. */
async function formFor(
  payload: ApiCreateGroup,
  signal: AbortSignal | undefined
): Promise<ChainGroupDefinition> {
  const rater = await raterOf(payload, signal);
  return groupDefinitionOf(payload.group, {
    isPrivate: payload.is_private,
    rater,
    defHash: null,
  });
}

/**
 * Stores the description document and commits the definition to it: the
 * definition, its document kept, ready to sign.
 */
async function definitionFor(
  payload: ApiCreateGroup,
  author: Hex,
  form: ChainGroupDefinition,
  signal: AbortSignal | undefined
) {
  const document = groupDocument({
    nonceWord: freshDocNonce(),
    payload,
    author,
    createdAt: Date.now(),
  });
  await storeDoc(document.bytes, signal);
  return {
    docCid: document.cid,
    definition: { ...form, defHash: document.defHash },
  };
}

/**
 * Makes a group on the 6529 Network from 6529.io's group form, controlled
 * by the connected wallet's identity. Returns once a block holds it, with
 * the group's id, `ObjectId(txId, 0, GROUP)`: 6529.io lists it under that
 * id once its mirror has copied the block.
 */
export async function writeChainGroupCreate(
  config: Config,
  wallet: Hex,
  input: ChainGroupWriteInput,
  signal?: AbortSignal
): Promise<ChainGroupReceipt> {
  input.onStage?.("preparing");
  checkForm(input.payload, input.inDesktop);
  // Before any read, and before the description document is stored.
  await assertGatewayReady(signal);
  const author = await identityOfWallet(wallet, signal);
  const form = await formFor(input.payload, signal);
  const { docCid, definition } = await definitionFor(
    input.payload,
    author.principalId,
    form,
    signal
  );
  const sent = await sendWalletWrite(
    (actor) => groupCreate(author.principalId, actor, definition),
    walletSigning(config, wallet),
    {
      pending: () => new ChainEntryPendingError(GROUP_PENDING, null),
      onStage: input.onStage,
      signal,
      about: { scope: null, write: "group" },
    }
  );
  return {
    groupId: objectId(sent.txId, 0, ObjectKind.GROUP),
    txId: sent.txId,
    docCid,
  };
}

/**
 * Replaces a group's definition on the 6529 Network with 6529.io's group
 * form: the group's next version, which every wave that follows the group
 * uses from the next transaction on. `groupId` is 6529.io's id of the
 * group or its chain id. Only the group's controller signs it; the
 * controller stays. Read at the head just before the draft, so the draft
 * names the version it replaces.
 */
export async function writeChainGroupReplace(
  config: Config,
  wallet: Hex,
  input: ChainGroupWriteInput & { readonly groupId: string },
  signal?: AbortSignal
): Promise<ChainGroupReceipt> {
  input.onStage?.("preparing");
  checkForm(input.payload, input.inDesktop);
  // Before any read, and before the description document is stored.
  await assertGatewayReady(signal);
  const author = await identityOfWallet(wallet, signal);
  const { groupId } = await resolveGroup(chainGroupIdOf(input.groupId), signal);
  const group = await wavesGateway.getGroupRecord(groupId, signal);
  if (group === null) {
    return refuse("This group isn't on the 6529 Network.");
  }
  if (lower(group.controller) !== lower(author.principalId)) {
    refuse(NOT_CONTROLLER);
  }
  if (
    group.definition.storedIncludes > 0 ||
    group.definition.storedExcludes > 0
  ) {
    refuse(STORED_LIST);
  }
  const form = await formFor(input.payload, signal);
  if (sameGroupForm(group.definition, form)) {
    refuse(UNCHANGED);
  }
  const { docCid, definition } = await definitionFor(
    input.payload,
    author.principalId,
    form,
    signal
  );
  // The reads and the store take time: another change since the first
  // read would be replaced without being seen.
  const current = await wavesGateway.getGroupRecord(groupId, signal);
  if (current?.version !== group.version) {
    refuse(
      "This group changed on the 6529 Network just now. Reload the page and try again."
    );
  }
  const sent = await sendWalletWrite(
    (actor) =>
      groupReplace(author.principalId, actor, {
        groupId,
        expectedVersion: group.version,
        definition,
      }),
    walletSigning(config, wallet),
    {
      pending: () => new ChainEntryPendingError(GROUP_PENDING, null),
      onStage: input.onStage,
      signal,
      about: { scope: input.groupId, write: "group" },
    }
  );
  return { groupId, txId: sent.txId, docCid };
}
