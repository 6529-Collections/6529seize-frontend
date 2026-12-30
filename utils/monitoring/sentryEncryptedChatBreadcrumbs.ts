import type { Breadcrumb } from "@sentry/nextjs";
import { validate as isUuid } from "uuid";
import { isChainId } from "@/helpers/chain-id.helpers";
import {
  canShowEncryptedInbox,
  getMessageIdFromPathname,
} from "@/helpers/navigation.helpers";

export const currentPathname = (): string | null => {
  try {
    // Missing outside the browser (server rendering, tests).
    const { location } = globalThis as { location?: Location };
    return location?.pathname ?? null;
  } catch {
    return null;
  }
};

/**
 * Click and input breadcrumbs describe the element by its aria-label, title
 * or alt text. On encrypted-chat pages those carry decrypted metadata, such
 * as attachment file names and chat names, so they are not recorded there.
 */
export function isEncryptedChatUiBreadcrumb(
  breadcrumb: Breadcrumb,
  pathname: string | null
): boolean {
  if (!pathname || !breadcrumb.category?.startsWith("ui.")) return false;
  if (canShowEncryptedInbox(pathname)) return true;

  // A saved wave link can also show the encrypted chat list in its sidebar.
  const wave = getMessageIdFromPathname(pathname);
  return wave !== null && (isChainId(wave) || isUuid(wave));
}
