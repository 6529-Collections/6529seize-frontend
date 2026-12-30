import { getAddress, isAddress } from "viem";
import { shortenAddress } from "@/helpers/address.helpers";
import { getCalendarDayIndex } from "@/helpers/timeDisplayHelpers";
import {
  formatDate,
  formatInteger,
  formatList,
  formatTime,
  selectPluralCategory,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/e2ee";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-notices";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  withDisplayTimeZone,
  withDisplayTimeZoneDate,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";
import {
  capRawLabel,
  cutVisible,
  dropInvisible,
  isDevicePlatform,
  limitMarks,
  MAX_DEVICE_LABEL_LENGTH,
} from "@/lib/e2ee/device-label";
import { getDmPeerId } from "@/lib/e2ee/dm-conversations";
import { safeAttachmentName } from "@/lib/e2ee/attachment-name";
import type {
  E2eeConversation,
  E2eeMember,
  E2eeMessage,
} from "@/lib/e2ee/types";

interface PluralKeys {
  readonly one: MessageKey;
  readonly other: MessageKey;
}

/** Plural-aware count copy with a locale-formatted `{count}`. */
export function tCount(
  locale: SupportedLocale,
  keys: PluralKeys,
  count: number,
  params: Record<string, string | number> = {}
): string {
  const key =
    selectPluralCategory(locale, count) === "one" ? keys.one : keys.other;
  return t(locale, key, { ...params, count: formatInteger(locale, count) });
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Short checksummed wallet ("0xAbCd…1234"); empty for a non-address. */
export function formatE2eeWallet(wallet: string | null | undefined): string {
  if (!wallet || !isAddress(wallet, { strict: false })) {
    return "";
  }
  return shortenAddress(getAddress(wallet));
}

/** The signing wallets a device notice carries (comma separated). */
function formatNoticeWallets(
  locale: SupportedLocale,
  detail: string | undefined
): string {
  const wallets = [
    ...new Set(
      (detail ?? "")
        .split(",")
        .map((wallet) => formatE2eeWallet(wallet.trim()))
        .filter((wallet) => wallet.length > 0)
    ),
  ];
  return wallets.length > 0 ? formatList(locale, wallets) : "";
}

interface E2eeTimeOptions {
  /** The display time zone; the device zone when omitted. */
  readonly zone?: DisplayTimeZone | undefined;
  /** Reference time for "today"; defaults to now. */
  readonly now?: number | undefined;
}

const CLOCK_TIME: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
};

const FULL_DATE: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

/** The year of a `getCalendarDayIndex` day. */
const getDayIndexYear = (dayIndex: number): number =>
  new Date(dayIndex * DAY_MS).getUTCFullYear();

/**
 * Compact timestamp: time today, day and month this year, full date
 * otherwise. Days follow the display zone, and a time outside the device zone
 * names its zone ("05:06 PM UTC").
 */
export function formatE2eeTimestamp(
  locale: SupportedLocale,
  ms: number,
  { zone = LOCAL_DISPLAY_TIME_ZONE, now = Date.now() }: E2eeTimeOptions = {}
): string {
  const day = getCalendarDayIndex(ms, zone.timeZone);
  const today = getCalendarDayIndex(now, zone.timeZone);
  if (day === today && Math.abs(now - ms) < DAY_MS) {
    return formatTime(locale, ms, withDisplayTimeZone(zone, CLOCK_TIME));
  }
  if (getDayIndexYear(day) === getDayIndexYear(today)) {
    return formatDate(
      locale,
      ms,
      withDisplayTimeZoneDate(zone, { day: "numeric", month: "short" })
    );
  }
  return formatDate(locale, ms, withDisplayTimeZoneDate(zone, FULL_DATE));
}

/**
 * Calendar day of `ms` in the display zone, for grouping a timeline by day.
 * Day helpers depend on the zone, so they run only in the client timeline,
 * which renders after the engine starts in the browser (never during SSR).
 */
export function getE2eeDayKey(
  ms: number,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE
): string {
  return String(getCalendarDayIndex(ms, zone.timeZone));
}

/**
 * Day separator label: Today, Yesterday, a weekday this week, else a date.
 * The day changes at midnight in the display zone.
 */
export function getE2eeDayLabel(
  locale: SupportedLocale,
  ms: number,
  { zone = LOCAL_DISPLAY_TIME_ZONE, now = Date.now() }: E2eeTimeOptions = {}
): string {
  const days =
    getCalendarDayIndex(now, zone.timeZone) -
    getCalendarDayIndex(ms, zone.timeZone);
  if (days === 0) {
    return t(locale, "e2ee.conversation.day.today");
  }
  if (days === 1) {
    return t(locale, "e2ee.conversation.day.yesterday");
  }
  if (days > 1 && days < 7) {
    return formatDate(
      locale,
      ms,
      withDisplayTimeZoneDate(zone, { weekday: "long" })
    );
  }
  return formatDate(
    locale,
    ms,
    withDisplayTimeZoneDate(zone, { dateStyle: "medium" })
  );
}

/** The machine-readable time for `<time>`, or none for a time out of range. */
export function getE2eeIsoDateTime(ms: number): string | undefined {
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Date and time in the display zone, naming the zone outside the device's. */
export function formatE2eeDateTime(
  locale: SupportedLocale,
  ms: number,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE
): string {
  return formatDate(
    locale,
    ms,
    withDisplayTimeZone(zone, { dateStyle: "medium", timeStyle: "short" })
  );
}

/**
 * The one "last active" line of every device list: "Active now" for the
 * browser in use, else the latest activity of either permission.
 */
export function formatE2eeLastActive(
  locale: SupportedLocale,
  activeNow: boolean,
  lastActiveAt: number | null,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE
): string {
  if (activeNow) {
    return t(locale, "e2ee.devices.activeNow");
  }
  return lastActiveAt === null
    ? t(locale, "e2ee.devices.lastActiveNever")
    : t(locale, "e2ee.devices.lastActive", {
        date: formatE2eeDateTime(locale, lastActiveAt, zone),
      });
}

/** A date without a time ("Nov 9, 2026"), its day taken in the display zone. */
export function formatE2eeDate(
  locale: SupportedLocale,
  ms: number,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE
): string {
  return formatDate(locale, ms, withDisplayTimeZoneDate(zone, FULL_DATE));
}

export function findMember(
  members: readonly E2eeMember[],
  profileId: string | null
): E2eeMember | null {
  if (!profileId) {
    return null;
  }
  return members.find((member) => member.profileId === profileId) ?? null;
}

/** The sender's file name made safe to show and save as (no bidi, paths). */
export const attachmentDisplayName = (
  locale: SupportedLocale,
  name: string
): string =>
  safeAttachmentName(name, t(locale, "e2ee.message.attachment.unnamed"));

/** Display name for a profile in a chat ("You" for the viewer). */
export function getMemberName(
  locale: SupportedLocale,
  members: readonly E2eeMember[],
  profileId: string | null,
  selfProfileId: string | null
): string {
  if (profileId && profileId === selfProfileId) {
    return t(locale, "e2ee.you");
  }
  const handle = findMember(members, profileId)?.handle;
  return handle ?? t(locale, "e2ee.unknownMember");
}

const TITLE_NAME_LIMIT = 3;

/** Chat title: the group name, else the other people's handles. */
export function getConversationTitle(
  locale: SupportedLocale,
  conversation: E2eeConversation,
  selfProfileId: string | null
): string {
  if (conversation.kind === "group" && conversation.name) {
    return conversation.name;
  }
  if (
    conversation.kind === "dm" &&
    !isUnpairedDm(conversation, selfProfileId)
  ) {
    return (
      getDmPeer(conversation, selfProfileId)?.handle ??
      t(locale, "e2ee.unknownMember")
    );
  }
  const others = conversation.members.filter(
    (member) => member.profileId !== selfProfileId
  );
  if (others.length === 0) {
    return t(locale, "e2ee.you");
  }
  const names = others.map(
    (member) => member.handle ?? t(locale, "e2ee.unknownMember")
  );
  if (names.length <= TITLE_NAME_LIMIT) {
    return formatList(locale, names);
  }
  return t(locale, "e2ee.conversation.titleMore", {
    names: formatList(locale, names.slice(0, TITLE_NAME_LIMIT), {
      style: "narrow",
      type: "unit",
    }),
    count: formatInteger(locale, names.length - TITLE_NAME_LIMIT),
  });
}

/** The other member of a DM, or null for groups. */
export function getDmPeer(
  conversation: E2eeConversation,
  selfProfileId: string | null
): E2eeMember | null {
  if (conversation.kind !== "dm") {
    return null;
  }
  return (
    conversation.dmPeer ??
    conversation.members.find(
      (member) => member.profileId === getDmPeerId(conversation, selfProfileId)
    ) ??
    null
  );
}

/**
 * A DM that does not hold exactly its two participants, with someone else
 * in it: shown like a group, by its members, never under one person's name.
 */
export function isUnpairedDm(
  conversation: E2eeConversation,
  selfProfileId: string | null
): boolean {
  return (
    conversation.kind === "dm" &&
    getDmPeer(conversation, selfProfileId) === null &&
    conversation.members.some((member) => member.profileId !== selfProfileId)
  );
}

const NOTICE_NAME_FALLBACK: MessageKey = "e2ee.someone";

function noticeNames(
  locale: SupportedLocale,
  members: readonly E2eeMember[],
  profileIds: readonly string[],
  selfProfileId: string | null,
  /** Mid-sentence objects read "alice removed you", not "removed You". */
  asObject = false
): string {
  if (profileIds.length === 0) {
    return t(locale, NOTICE_NAME_FALLBACK);
  }
  return formatList(
    locale,
    profileIds.map((id) =>
      asObject && id === selfProfileId
        ? t(locale, "e2ee.youObject")
        : getMemberName(locale, members, id, selfProfileId)
    )
  );
}

/**
 * The platform's name, or "Unnamed device". The platform is server data:
 * a switch, unlike an object lookup, cannot land on a built-in property
 * such as "constructor".
 */
function noticePlatformKey(platform: string): MessageKey {
  if (!isDevicePlatform(platform)) {
    return "e2ee.notice.unnamedDevice";
  }
  switch (platform) {
    case "web":
      return "e2ee.devices.platform.web";
    case "desktop":
      return "e2ee.devices.platform.desktop";
    case "phone":
      return "e2ee.devices.platform.phone";
  }
}

/**
 * Control characters, line and paragraph separators and bidirectional
 * marks: a device name could use them to reorder or break the sentence it
 * is shown in.
 */
const UNSAFE_LABEL_CHARS = /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu;

/**
 * Quotation marks of any script, and the marks that look like them:
 * ornamental quotes, modifier letter double primes and apostrophes, double
 * primes, the Hebrew gershayim, halfwidth corner brackets and ditto marks.
 * The emoji quote ornaments go in dropQuoteOrnaments. The notice quotes
 * each device name, so a name must not carry its own quotes and close the
 * quotation early.
 */
const QUOTATION_MARKS =
  /[\p{Pi}\p{Pf}"\u02BA\u02DD\u02EE\u05F4\u201A\u201E\u2033\u2036\u275B-\u2760\u2E42\u3003\u300C-\u300F\u301D-\u301F\uFF02\uFF62\uFF63]/gu;

/** Removes the heavy quotation mark ornaments (U+1F676 to U+1F678). */
function dropQuoteOrnaments(value: string): string {
  let out = "";
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint < 0x1f676 || codePoint > 0x1f678) {
      out += character;
    }
  }
  return out;
}

/**
 * What a name may not start with: combining marks and joiners, which would
 * attach to the quote before it. A name of nothing else becomes empty, so
 * the line names the platform.
 */
const LEADING_ATTACHED = /^[\p{M}\u200C\u200D\s]+/u;

/** Curly apostrophes, as in "Bob’s iPhone", become straight ones. */
const CURLY_APOSTROPHES = /[\u2018\u2019]/gu;

/** Device names listed in one line; the rest are counted. */
const MAX_NAMED_DEVICES = 5;

/**
 * First strong isolate and pop directional isolate: a device name between
 * them keeps its own direction, so a right-to-left name cannot pull the
 * sentence's punctuation or wallet into its run.
 */
const FIRST_STRONG_ISOLATE = String.fromCodePoint(0x2068);
const POP_DIRECTIONAL_ISOLATE = String.fromCodePoint(0x2069);

/**
 * A device name from the server's device directory, as a notice may show
 * it: without unsafe or invisible characters, on one line, at most three
 * combining marks per character, at most 48 visible characters.
 */
export function cleanNoticeDeviceLabel(label: string): string {
  // Direction marks and separators become spaces before invisible
  // characters are dropped, so they cannot join two words into one.
  const cleaned = dropInvisible(
    dropQuoteOrnaments(
      capRawLabel(label)
        .replaceAll(UNSAFE_LABEL_CHARS, " ")
        .replaceAll(CURLY_APOSTROPHES, "'")
        .replaceAll(QUOTATION_MARKS, "")
    )
  )
    .replaceAll(/\s+/gu, " ")
    .replace(LEADING_ATTACHED, "")
    .trim();
  return cutVisible(limitMarks(cleaned), MAX_DEVICE_LABEL_LENGTH).trim();
}

type NoticeDevices = NonNullable<NonNullable<E2eeMessage["notice"]>["devices"]>;

/**
 * "“Chrome on Windows” and 6529 app" for a device notice. Each name from
 * the server is quoted, so it cannot pass for the app's own words, and
 * isolated from the text around it.
 */
function formatNoticeDevices(
  locale: SupportedLocale,
  devices: NoticeDevices
): string {
  const names = devices.slice(0, MAX_NAMED_DEVICES).map((device) => {
    const label = cleanNoticeDeviceLabel(device.label);
    if (label.length > 0) {
      return t(locale, "e2ee.notice.deviceName", {
        name: `${FIRST_STRONG_ISOLATE}${label}${POP_DIRECTIONAL_ISOLATE}`,
      });
    }
    return t(locale, noticePlatformKey(device.platform));
  });
  const more = devices.length - names.length;
  if (more > 0) {
    names.push(
      tCount(
        locale,
        {
          one: "e2ee.notice.moreDevices.one",
          other: "e2ee.notice.moreDevices.other",
        },
        more
      )
    );
  }
  return formatList(locale, names);
}

/** True for the notices that name devices a commit added or removed. */
export function isDeviceNotice(message: E2eeMessage): boolean {
  const type = message.notice?.type;
  return (
    message.kind === "notice" &&
    (type === "device_added" || type === "device_removed")
  );
}

/** Whose device it is, and whether they added it themselves. */
interface NoticeOwner {
  readonly name: string;
  /** The mid-sentence form: "you" for the viewer. */
  readonly object: string;
  readonly isActor: boolean;
}

/**
 * The unverified copy. When someone else added the device, the line says
 * whose it is ("alice added a new device for bob").
 */
function unverifiedNamedText(
  locale: SupportedLocale,
  count: number,
  input: {
    readonly actor: string;
    readonly owner: NoticeOwner;
    readonly names: string;
    readonly wallet: string;
  }
): string {
  const params = {
    name: input.actor,
    devices: input.names,
    owner: input.owner.object,
  };
  if (input.wallet) {
    return tCount(
      locale,
      input.owner.isActor
        ? {
            one: "e2ee.notice.deviceAddedNamedUnverified.one",
            other: "e2ee.notice.deviceAddedNamedUnverified.other",
          }
        : {
            one: "e2ee.notice.deviceAddedNamedUnverifiedFor.one",
            other: "e2ee.notice.deviceAddedNamedUnverifiedFor.other",
          },
      count,
      { ...params, wallet: input.wallet }
    );
  }
  return tCount(
    locale,
    input.owner.isActor
      ? {
          one: "e2ee.notice.deviceAddedNamedUnverifiedNoWallet.one",
          other: "e2ee.notice.deviceAddedNamedUnverifiedNoWallet.other",
        }
      : {
          one: "e2ee.notice.deviceAddedNamedUnverifiedForNoWallet.one",
          other: "e2ee.notice.deviceAddedNamedUnverifiedForNoWallet.other",
        },
    count,
    params
  );
}

/**
 * True for the security lines (D258): devices added or removed, and changes
 * in a person's post-quantum keys. They show their time and are announced.
 */
export function isSecurityNotice(message: E2eeMessage): boolean {
  return (
    isDeviceNotice(message) ||
    (message.kind === "notice" &&
      message.notice?.type === "security_keys_changed")
  );
}

/** "security_keys_changed" copy: first enrolment, or keys replaced. */
function securityKeysText(
  locale: SupportedLocale,
  notice: NonNullable<E2eeMessage["notice"]>,
  ownerName: string,
  isSelf: boolean
): string {
  if (notice.detail === "enrolled") {
    return isSelf
      ? t(locale, "e2ee.notice.securityKeysEnrolledYou")
      : t(locale, "e2ee.notice.securityKeysEnrolled", { name: ownerName });
  }
  return isSelf
    ? t(locale, "e2ee.notice.securityKeysReplacedYou")
    : t(locale, "e2ee.notice.securityKeysReplaced", { name: ownerName });
}

/** "device_added" copy for a notice that names its devices (D258). */
function namedDeviceAddedText(
  locale: SupportedLocale,
  notice: NonNullable<E2eeMessage["notice"]>,
  devices: NoticeDevices,
  actor: string,
  owner: NoticeOwner
): string {
  const wallet = formatNoticeWallets(locale, notice.detail);
  const names = formatNoticeDevices(locale, devices);
  if (notice.unverified === true) {
    return unverifiedNamedText(locale, devices.length, {
      actor,
      owner,
      names,
      wallet,
    });
  }
  return wallet
    ? tCount(
        locale,
        {
          one: "e2ee.notice.deviceAddedNamedWallet.one",
          other: "e2ee.notice.deviceAddedNamedWallet.other",
        },
        devices.length,
        { name: owner.name, devices: names, wallet }
      )
    : tCount(
        locale,
        {
          one: "e2ee.notice.deviceAddedNamed.one",
          other: "e2ee.notice.deviceAddedNamed.other",
        },
        devices.length,
        { name: owner.name, devices: names }
      );
}

/**
 * "device_added" copy. A device not yet verified for its owner on this
 * device says so plainly, naming who added it (`actor`) and whose it is
 * (`owner.object`, the mid-sentence form: "you"). Notices saved before
 * they named their devices keep the copy without names.
 */
function deviceAddedText(
  locale: SupportedLocale,
  notice: NonNullable<E2eeMessage["notice"]>,
  actor: string,
  owner: NoticeOwner
): string {
  if (notice.devices && notice.devices.length > 0) {
    return namedDeviceAddedText(locale, notice, notice.devices, actor, owner);
  }
  const wallet = formatNoticeWallets(locale, notice.detail);
  if (notice.unverified === true) {
    return wallet
      ? t(locale, "e2ee.notice.deviceAddedUnverified", {
          name: actor,
          wallet,
          owner: owner.object,
        })
      : t(locale, "e2ee.notice.deviceAddedUnverifiedNoWallet", {
          name: actor,
          owner: owner.object,
        });
  }
  return wallet
    ? t(locale, "e2ee.notice.deviceAddedWallet", { name: owner.name, wallet })
    : t(locale, "e2ee.notice.deviceAdded", { name: owner.name });
}

/** "device_removed" copy, naming the devices when the notice has them. */
function deviceRemovedText(
  locale: SupportedLocale,
  notice: NonNullable<E2eeMessage["notice"]>,
  ownerName: string
): string {
  const devices = notice.devices;
  if (!devices || devices.length === 0) {
    return t(locale, "e2ee.notice.deviceRemoved", { name: ownerName });
  }
  return tCount(
    locale,
    {
      one: "e2ee.notice.deviceRemovedNamed.one",
      other: "e2ee.notice.deviceRemovedNamed.other",
    },
    devices.length,
    { name: ownerName, devices: formatNoticeDevices(locale, devices) }
  );
}

/** Timeline copy for a system notice (contract 8.6). */
export function getNoticeText(
  locale: SupportedLocale,
  message: E2eeMessage,
  members: readonly E2eeMember[],
  selfProfileId: string | null
): string {
  const notice = message.notice;
  if (!notice) {
    return "";
  }
  const actorId = notice.actorProfileId;
  const actor = actorId
    ? getMemberName(locale, members, actorId, selfProfileId)
    : t(locale, NOTICE_NAME_FALLBACK);
  const targets = noticeNames(
    locale,
    members,
    notice.targetProfileIds,
    selfProfileId
  );
  const objects = noticeNames(
    locale,
    members,
    notice.targetProfileIds,
    selfProfileId,
    true
  );
  const owner = notice.targetProfileIds[0] ?? actorId;
  const ownerName = owner
    ? getMemberName(locale, members, owner, selfProfileId)
    : t(locale, NOTICE_NAME_FALLBACK);

  switch (notice.type) {
    case "created":
      return t(locale, "e2ee.notice.created", { actor });
    case "joined":
      return actorId && !notice.targetProfileIds.includes(actorId)
        ? t(locale, "e2ee.notice.added", { actor, targets: objects })
        : t(locale, "e2ee.notice.joined", { targets });
    case "left":
      return t(locale, "e2ee.notice.left", {
        actor: actorId ? actor : targets,
      });
    case "removed":
      return actorId
        ? t(locale, "e2ee.notice.removed", { actor, targets: objects })
        : t(locale, "e2ee.notice.removedNoActor", { targets });
    case "device_added":
      return deviceAddedText(locale, notice, actor, {
        name: ownerName,
        object: noticeNames(
          locale,
          members,
          owner ? [owner] : [],
          selfProfileId,
          true
        ),
        isActor: owner !== null && owner === actorId,
      });
    case "device_removed":
      return deviceRemovedText(locale, notice, ownerName);
    case "renamed":
      return notice.detail
        ? t(locale, "e2ee.notice.renamed", { actor, name: notice.detail })
        : t(locale, "e2ee.notice.renamedNoName", { actor });
    case "admins_changed":
      return t(locale, "e2ee.notice.adminsChanged", { actor });
    case "safety_code_changed":
      return t(locale, "e2ee.notice.safetyCodeChanged");
    case "security_keys_changed":
      return securityKeysText(
        locale,
        notice,
        ownerName,
        owner !== null && owner === selfProfileId
      );
    default:
      return "";
  }
}

const PREVIEW_MAX_CHARS = 120;

/** One-line preview of a chat's last message for lists. */
export function getMessagePreview(
  locale: SupportedLocale,
  message: E2eeMessage | null,
  members: readonly E2eeMember[],
  selfProfileId: string | null
): string {
  if (!message) {
    return t(locale, "e2ee.list.preview.none");
  }
  if (message.kind === "notice") {
    return getNoticeText(locale, message, members, selfProfileId);
  }
  if (message.undecryptable) {
    return t(locale, "e2ee.list.preview.undecryptable");
  }
  if (message.deleted) {
    return t(locale, "e2ee.list.preview.deleted");
  }
  const text = message.text.replaceAll(/\s+/g, " ").trim();
  if (text.length > 0) {
    return text.length > PREVIEW_MAX_CHARS
      ? `${text.slice(0, PREVIEW_MAX_CHARS)}…`
      : text;
  }
  if (message.attachments.length > 0) {
    return t(locale, "e2ee.list.preview.attachment");
  }
  return t(locale, "e2ee.list.preview.none");
}

/** "abcd efgh ijkl mnop" from the engine, normalized to 4 groups of 4. */
export function formatSafetyCode(code: string): string[] {
  const compact = code.replaceAll(/[^0-9a-f]/gi, "").toLowerCase();
  const groups: string[] = [];
  for (let index = 0; index < compact.length; index += 4) {
    groups.push(compact.slice(index, index + 4));
  }
  return groups;
}
