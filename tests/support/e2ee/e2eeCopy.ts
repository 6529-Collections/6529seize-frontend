import { E2EE_MESSAGES as E2EE_PAGE_MESSAGES } from "../../../i18n/messages/e2ee";
import { E2EE_SHARED_MESSAGES } from "../../../i18n/messages/e2ee-shared";
import { E2EE_BACKUP_SETUP_MESSAGES } from "../../../i18n/messages/e2ee-backup-setup";
import { E2EE_NOTICE_MESSAGES } from "../../../i18n/messages/e2ee-notices";
import { E2EE_PQ_MESSAGES } from "../../../i18n/messages/e2ee-pq";

/**
 * Encrypted-messages copy shared by Jest and the Playwright packs, read from
 * the en-US source dictionary so a copy change updates both at once.
 */

// Backup setup, notices and post-quantum approval have separate namespaces.
const E2EE_MESSAGES = {
  ...E2EE_SHARED_MESSAGES,
  ...E2EE_PAGE_MESSAGES,
  ...E2EE_BACKUP_SETUP_MESSAGES,
  ...E2EE_NOTICE_MESSAGES,
  ...E2EE_PQ_MESSAGES,
} as const;

type E2eeMessageKey = keyof typeof E2EE_MESSAGES;

const escapeRegExp = (value: string) =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

const templatePattern = (template: string): RegExp =>
  new RegExp(
    template.split(/\{\w+\}/u).map(escapeRegExp).join(".+"),
    "u"
  );

/** Matches a message template anywhere in a text; `{params}` match any text. */
export function e2eeMessagePattern(key: E2eeMessageKey): RegExp {
  return templatePattern(E2EE_MESSAGES[key]);
}

/** One message with its `{params}` filled in, as the app renders it. */
export function e2eeMessage(
  key: E2eeMessageKey,
  params: Readonly<Record<string, string>> = {}
): string {
  return E2EE_MESSAGES[key].replaceAll(
    /\{(\w+)\}/gu,
    (match, name: string) => params[name] ?? match
  );
}

/** Matches exactly one of the given messages (a whole accessible name). */
export function e2eeExactMessages(...keys: readonly E2eeMessageKey[]): RegExp {
  return new RegExp(
    `^(?:${keys.map((key) => escapeRegExp(E2EE_MESSAGES[key])).join("|")})$`,
    "u"
  );
}

export const SPLIT_VIEW_BANNER = E2EE_MESSAGES["e2ee.banner.splitView"];

/** The setup card point about history living on devices (and backup). */
export const NO_BACKUP_WARNING = E2EE_MESSAGES["e2ee.enroll.point.noBackup"];
/** The same point in the 6529 app. */
export const NO_BACKUP_WARNING_APP =
  E2EE_MESSAGES["e2ee.enroll.point.noBackupApp"];
/** The encrypted inbox's new-device alert (where the server has no notices). */
export const NEW_DEVICE_NOTICE = e2eeMessagePattern("e2ee.devices.newDevice");
