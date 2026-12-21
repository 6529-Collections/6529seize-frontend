import {
  duplicateImport,
  loadMessage,
  preparePayload,
  loadHistoryPage,
} from "./history";
import { asE2eeApiError } from "../api-errors";
import { confirmOutboxActivity } from "./inbox-activity";
import type { ApiE2eeNotifyHint, ApiE2eeNotifyKind } from "../api-types";
import { mediaFromFile, uploadMedia } from "../media";
import {
  encodePayload,
  isPollEvent,
  newMessageId,
  PayloadError,
  type MsgPayload,
  type Payload,
  type PayloadAttachment,
} from "../payload";
import type { StoredMessage, StoredOutboxItem } from "../records";
import type { E2eeImported } from "../types";
import {
  checkpoint,
  isActive,
  ownDeviceKey,
  requireActiveGroup,
  requireMls,
  type EngineContext,
} from "./context";
import { E2eeError, RetryableError } from "./errors";
import { importedText, isValidImported, toImportedPayload } from "./imported";
import { applyPayload } from "./messages";
import { pollAttemptKey, pollRoster, pollRosterHash } from "./poll-roster";
import type { GroupRuntime } from "./store";
import { catchUpGroup } from "./sync";

/** Outbox, local echo and message submission (3.4, 6, 8.3). */

const MAX_NOTIFY = 200;

const isNetworkish = (error: unknown): boolean => {
  if (error instanceof RetryableError) {
    return true;
  }
  const apiError = asE2eeApiError(error);
  return (
    apiError !== null &&
    (apiError.status === 0 || apiError.status >= 500 || apiError.status === 429)
  );
};

function hintKind(
  profileId: string,
  mentions: ReadonlySet<string>,
  replyAuthor: string | null
): ApiE2eeNotifyKind {
  if (mentions.has(profileId)) {
    return "mention";
  }
  return profileId === replyAuthor ? "reply" : "message";
}

/** Content-free hints: profile ids and a kind only, never text (7.3). */
function computeNotify(
  ctx: EngineContext,
  runtime: GroupRuntime,
  payload: Payload
): ApiE2eeNotifyHint[] {
  // Imported history is old news: it never wakes anyone.
  if (payload.t !== "poll" && (payload.t !== "msg" || payload.imp)) {
    return [];
  }
  const recipients = new Set<string>();
  for (const member of runtime.record.members) {
    if (member.profileId !== null && member.profileId !== ctx.profileId) {
      recipients.add(member.profileId);
    }
  }
  const mentions = new Set(payload.t === "msg" ? payload.mentions : []);
  const replyAuthor =
    payload.t === "msg" && payload.reply
      ? (runtime.messages.get(payload.reply)?.senderProfileId ?? null)
      : null;
  return [...recipients]
    .map((profileId) => ({
      profile_id: profileId,
      kind: hintKind(profileId, mentions, replyAuthor),
    }))
    .slice(0, MAX_NOTIFY);
}

function validate(payload: Payload): void {
  try {
    encodePayload(payload);
  } catch (error) {
    if (error instanceof PayloadError) {
      throw new E2eeError("E2EE_INVALID_INPUT", error.code);
    }
    throw error;
  }
}

function localEcho(
  ctx: EngineContext,
  g: string,
  payload: MsgPayload
): StoredMessage {
  return {
    id: payload.id,
    g,
    seq: 0,
    kind: "message",
    senderProfileId: ctx.profileId,
    senderDeviceKey: ownDeviceKey(ctx),
    ts: payload.ts,
    serverTs: payload.ts,
    text: payload.text,
    mentions: [...payload.mentions],
    reply: payload.reply ?? null,
    attachments: payload.att ?? [],
    editedAt: null,
    deleted: false,
    reactions: {},
    sigOk: true,
    undecryptable: false,
    pending: true,
    epoch: null,
    body: null,
    sig: null,
    ...(payload.imp ? { imported: payload.imp } : {}),
  };
}

async function enqueue(
  ctx: EngineContext,
  runtime: GroupRuntime,
  payload: Payload
): Promise<void> {
  validate(payload);
  const item: StoredOutboxItem = {
    id: payload.id,
    g: runtime.record.g,
    payload,
    notify: [],
    createdAt: ctx.now(),
    sealed: null,
  };
  await ctx.queue.run(async () => {
    if (
      payload.t === "msg" &&
      ctx.openConversation === runtime.record.g &&
      !runtime.followingLatest
    )
      await loadHistoryPage(ctx, runtime);
    if (!(await preparePayload(ctx, runtime, payload))) return;
    if (payload.t === "msg" && payload.reply)
      await loadMessage(ctx, runtime, payload.reply);
    item.notify = computeNotify(ctx, runtime, payload);
    if (payload.t === "msg") {
      const echo = localEcho(ctx, runtime.record.g, payload);
      runtime.messages.set(echo.id, echo);
      runtime.dirty.add(echo.id);
    } else if (!isPollEvent(payload)) {
      item.changedTarget = applyPayload(runtime, payload, {
        g: runtime.record.g,
        seq: 0,
        serverTs: payload.ts,
        senderProfileId: ctx.profileId,
        senderDeviceKey: ownDeviceKey(ctx),
        sigOk: true,
        epoch: null,
        body: null,
        sig: null,
        pending: true,
      });
    }
    runtime.outbox.set(item.id, item);
    await checkpoint(ctx, {
      groups: [runtime],
      outbox: [item],
      skipWasm: true,
    });
    ctx.store.touch(runtime.record.g);
  });
}

/**
 * Encrypts and uploads a message's files in order. Images are numbered so
 * their neutral names ("image.jpg", "image-2.jpg") stay distinct; moved
 * history (`keepNames`) keeps the names already shown in the old DM.
 */
async function uploadFiles(
  ctx: EngineContext,
  runtime: GroupRuntime,
  files: readonly File[],
  keepNames = false
): Promise<PayloadAttachment[]> {
  const attachments: PayloadAttachment[] = [];
  let images = 0;
  for (const file of files) {
    // In order, one at a time: each image's number depends on the files
    // before it, and attachments keep the order the files were picked in.
    const media = await mediaFromFile(file, {
      imageNumber: images + 1,
      keepName: keepNames,
    });
    if (media.neutralName) {
      images += 1;
    }
    attachments.push(
      await uploadMedia({
        api: ctx.api,
        g: runtime.record.g,
        deviceKey: ownDeviceKey(ctx),
        media,
      })
    );
  }
  return attachments;
}

export async function queueMessage(
  ctx: EngineContext,
  g: string,
  input: {
    text: string;
    mentions?: string[];
    reply?: string | null;
    files?: File[];
  }
): Promise<void> {
  const runtime = requireActiveGroup(ctx, g);
  const attachments = await uploadFiles(ctx, runtime, input.files ?? []);
  const payload: MsgPayload = {
    v: 1,
    t: "msg",
    id: newMessageId(),
    ts: ctx.now(),
    text: input.text,
    mentions: [...new Set(input.mentions ?? [])],
  };
  if (input.reply) {
    payload.reply = input.reply;
  }
  if (attachments.length > 0) {
    payload.att = attachments;
  }
  await enqueue(ctx, runtime, payload);
}

/**
 * Queues a copy of an unsent message (D172) in `g`: text, mentions and
 * attachments (already uploaded, so no new upload); not a reply, which
 * pointed into the old conversation. Returns the new message id.
 */
export async function queueUnsentCopy(
  ctx: EngineContext,
  g: string,
  source: StoredMessage
): Promise<string> {
  const runtime = requireActiveGroup(ctx, g);
  const payload: MsgPayload = {
    v: 1,
    t: "msg",
    id: newMessageId(),
    ts: ctx.now(),
    text: source.text,
    mentions: [...new Set(source.mentions)],
  };
  if (source.attachments.length > 0) {
    payload.att = source.attachments.map((attachment) => ({ ...attachment }));
  }
  await enqueue(ctx, runtime, payload);
  return payload.id;
}

/**
 * Queues one message moved from an unencrypted DM (D146). Returns false,
 * sending nothing, when the chat already holds a copy of that original.
 */
export async function queueImported(
  ctx: EngineContext,
  g: string,
  input: {
    text: string;
    imported: E2eeImported;
    reply?: string | null;
    files?: File[];
  }
): Promise<boolean> {
  const runtime = requireActiveGroup(ctx, g);
  const { text, headerLength } = importedText(input.imported, input.text);
  const imp = toImportedPayload(input.imported, headerLength);
  if (!isValidImported(imp, text)) {
    throw new E2eeError("E2EE_INVALID_INPUT", "E2EE_IMPORT_INVALID");
  }
  const id = newMessageId();
  if (await ctx.queue.run(() => duplicateImport(ctx, runtime, id, imp))) {
    return false;
  }
  const attachments = await uploadFiles(ctx, runtime, input.files ?? [], true);
  const payload: MsgPayload = {
    v: 1,
    t: "msg",
    id,
    ts: ctx.now(),
    text,
    mentions: [],
    imp,
  };
  if (input.reply) {
    payload.reply = input.reply;
  }
  if (attachments.length > 0) {
    payload.att = attachments;
  }
  await enqueue(ctx, runtime, payload);
  return true;
}

export async function queueTargeted(
  ctx: EngineContext,
  g: string,
  build: (base: { v: 1; id: string; ts: number }) => Payload
): Promise<void> {
  const runtime = requireActiveGroup(ctx, g);
  await enqueue(
    ctx,
    runtime,
    build({ v: 1, id: newMessageId(), ts: ctx.now() })
  );
}

type SendStep = "sent" | "empty" | "stale" | "failed" | "dropped" | "inactive";

const oldestOutbox = (runtime: GroupRuntime): StoredOutboxItem | null =>
  [...runtime.outbox.values()]
    .filter((entry) => entry.acceptedSeq === undefined)
    .sort((a, b) => a.createdAt - b.createdAt)[0] ?? null;

async function markSent(
  ctx: EngineContext,
  runtime: GroupRuntime,
  item: StoredOutboxItem,
  sent: { seq: number; created_at: number }
): Promise<void> {
  if (isPollEvent(item.payload)) {
    item.acceptedSeq = sent.seq;
    await checkpoint(ctx, {
      groups: [runtime],
      outbox: [item],
      skipWasm: true,
    });
    return;
  }
  runtime.outbox.delete(item.id);
  runtime.record.sentSeqs.push(sent.seq);
  confirmOutboxActivity(runtime.record, item, sent.created_at);
  const echo = await loadMessage(ctx, runtime, item.id);
  if (echo && item.payload.t === "msg") {
    echo.pending = false;
    echo.seq = sent.seq;
    echo.serverTs = sent.created_at;
    runtime.dirty.add(echo.id);
  }
  runtime.record.updatedAt = Math.max(
    runtime.record.updatedAt,
    sent.created_at
  );
  await checkpoint(ctx, {
    groups: [runtime],
    deleteOutbox: [item.id],
    skipWasm: true,
  });
  ctx.store.touch(runtime.record.g);
}

async function dropItem(
  ctx: EngineContext,
  runtime: GroupRuntime,
  item: StoredOutboxItem,
  code: string | null
): Promise<void> {
  runtime.outbox.delete(item.id);
  const echo = await loadMessage(ctx, runtime, item.id);
  if (item.payload.t === "msg" && echo?.pending === true) {
    runtime.messages.delete(item.id);
    runtime.dirty.delete(item.id);
    runtime.deleted.add(item.id);
  }
  ctx.store.error = code ?? "E2EE_SEND_FAILED";
  await checkpoint(ctx, {
    groups: [runtime],
    deleteOutbox: [item.id],
    skipWasm: true,
  });
  ctx.store.touch(runtime.record.g);
}

/** Encrypts and submits the oldest outbox item. Runs inside the queue. */
export async function sendNext(
  ctx: EngineContext,
  runtime: GroupRuntime
): Promise<SendStep> {
  if (!isActive(runtime)) {
    return "inactive";
  }
  try {
    await catchUpGroup(ctx, runtime);
  } catch (error) {
    if (isNetworkish(error)) {
      return "failed";
    }
    throw error;
  }
  if (!isActive(runtime)) return "inactive";
  const expiredAck = [...runtime.outbox.values()].find(
    (entry) =>
      entry.acceptedSeq !== undefined &&
      entry.acceptedSeq <= (runtime.listedThrough ?? 0)
  );
  if (expiredAck) {
    // A confirmed send is inserted atomically with the group head. Reaching
    // its sequence without the ciphertext means the log item is unavailable
    // (for example, after retention expiry). Report the normal send error.
    await dropItem(ctx, runtime, expiredAck, "E2EE_SEND_FAILED");
    return "dropped";
  }
  const item = oldestOutbox(runtime);
  if (!item) {
    return "empty";
  }
  const roster = item.payload.t === "poll" ? pollRoster(runtime.record) : null;
  const payload =
    item.payload.t === "poll" && roster
      ? { ...item.payload, rosterHash: pollRosterHash(roster) }
      : item.payload;
  const sealed = requireMls(ctx).encryptMessage(
    runtime.record.g,
    encodePayload(payload)
  );
  const attempt = isPollEvent(payload) ? pollAttemptKey(sealed.data) : null;
  if (attempt !== null) {
    item.pollAttempts = { ...item.pollAttempts, [attempt]: sealed.epoch };
    if (roster) {
      item.pollAttemptRosters ??= {};
      item.pollAttemptRosters[String(sealed.epoch)] ??= roster;
    }
  }
  item.sealed = {
    epoch: sealed.epoch,
    data: sealed.data,
    epochFp: sealed.epoch_fp,
  };
  await checkpoint(ctx, { groups: [runtime], outbox: [item] });
  try {
    const sent = await ctx.api.sendMessage(runtime.record.g, {
      epoch: sealed.epoch,
      data: sealed.data,
      epoch_fp: sealed.epoch_fp,
      sender_device_key: ownDeviceKey(ctx),
      ...(item.notify.length > 0 ? { notify: item.notify } : {}),
    });
    await markSent(ctx, runtime, item, sent);
    return "sent";
  } catch (error) {
    const apiError = asE2eeApiError(error);
    if (!apiError || isNetworkish(error)) {
      return "failed";
    }
    item.sealed = null;
    if (apiError.code === "E2EE_EPOCH_STALE") {
      if (attempt && item.pollAttempts) delete item.pollAttempts[attempt];
      await checkpoint(ctx, {
        groups: [runtime],
        outbox: [item],
        skipWasm: true,
      });
      return "stale";
    }
    await dropItem(ctx, runtime, item, apiError.code);
    return "dropped";
  }
}
