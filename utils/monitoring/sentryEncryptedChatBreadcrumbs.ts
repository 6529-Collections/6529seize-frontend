import type { Breadcrumb } from "@sentry/nextjs";
import { canShowEncryptedInbox } from "@/helpers/navigation.helpers";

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
  return (
    breadcrumb.category?.startsWith("ui.") === true &&
    pathname !== null &&
    canShowEncryptedInbox(pathname)
  );
}
