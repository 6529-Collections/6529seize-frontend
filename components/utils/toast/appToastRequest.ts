/**
 * A plain success or error toast requested with a window event, so code
 * outside the root bundle need not import the toast library (see
 * hooks/useNativeSaveToDevice.ts). Any script on the page can dispatch the
 * event, so the root's AppToastContainer shows only a short plain title:
 * no links, actions, rich content, timing or toast ids. This module has no
 * dependencies, so importing it adds nothing else to a bundle.
 */
export const APP_TOAST_EVENT = "6529:app-toast";

/** Longer titles are ignored, not truncated. */
const MAX_APP_TOAST_TITLE_LENGTH = 200;

type AppToastRequest = {
  readonly type: "success" | "error";
  readonly title: string;
};

const REQUEST_KEYS: readonly string[] = ["type", "title"];

/**
 * The checked request, or null. Each field is read once and the values
 * checked are the values returned: a getter or a Proxy could answer a
 * second read differently.
 */
function toAppToastRequest(value: unknown): AppToastRequest | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const keys = Object.keys(value);
  if (
    keys.length !== REQUEST_KEYS.length ||
    !REQUEST_KEYS.every((key) => keys.includes(key))
  ) {
    return null;
  }
  const { type, title } = value as Record<string, unknown>;
  if (
    (type === "success" || type === "error") &&
    typeof title === "string" &&
    title.trim() !== "" &&
    title.length <= MAX_APP_TOAST_TITLE_LENGTH
  ) {
    return { type, title };
  }
  return null;
}

/**
 * The request an event carries, or null for anything else: another event
 * type, a missing or malformed detail, extra fields, or an empty or
 * over-long title. Never throws.
 */
export function readAppToastRequest(event: Event): AppToastRequest | null {
  try {
    if (!(event instanceof CustomEvent)) {
      return null;
    }
    const detail: unknown = event.detail;
    return toAppToastRequest(detail);
  } catch {
    // A detail whose getters throw is not a request.
    return null;
  }
}

/** Asks the root's toast container to show a plain toast. */
export function requestAppToast(request: AppToastRequest): void {
  const detail: AppToastRequest = { type: request.type, title: request.title };
  globalThis.dispatchEvent(new CustomEvent(APP_TOAST_EVENT, { detail }));
}
