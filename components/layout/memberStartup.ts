import { AUTH_STORAGE_KEYS } from "@/services/auth/auth.utils";

// Run during head parsing. Marks the document when this browser holds a stored
// sign-in, so content for newcomers can stay hidden until React has checked
// it. Only the document root is marked; the server's HTML stays untouched.
// The legacy pair is what auth.utils migrates into the accounts list.
export const MEMBER_STARTUP_SCRIPT = `(() => {
  try {
    if (globalThis.location.pathname !== "/") return;
    const read = key => globalThis.localStorage.getItem(key);
    const accounts = JSON.parse(read(${JSON.stringify(AUTH_STORAGE_KEYS.accounts)}) ?? "null");
    const hasAccount = Array.isArray(accounts)
      ? accounts.length > 0
      : Boolean(read(${JSON.stringify(AUTH_STORAGE_KEYS.legacyAddress)}) && read(${JSON.stringify(AUTH_STORAGE_KEYS.legacyRefreshToken)}));
    if (hasAccount) {
      document.documentElement.setAttribute("data-member-startup", "true");
    }
  } catch {
    // Unavailable or invalid storage means there is no session to restore.
  }
})();`;

// "pending" is dropped once the session is known, so an expired sign-in shows
// the newcomer content again.
export const MEMBER_STARTUP_STYLES = `
:root[data-member-startup] [data-newcomer-content="pending"] { display: none; }
`;
