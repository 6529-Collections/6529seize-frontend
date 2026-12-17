import { setDisplayReporter } from "./display-response";
import { toIdentityPathSegment } from "./identity-path-segment";

type DisplaySource = "completed" | "finalized";
type Listener = () => void;
// Only mounted profile headers and dialogs subscribe. Retain no URLs, API data,
// credentials or query parameters. SSR never shares state between visitors.
const subscribers = new Map<string, Set<Listener>>();
const source = new Map<string, Map<string, DisplaySource>>();

function displayKey(id: string) {
  if (id.startsWith("profiles/")) {
    const [, identity, ...rest] = id.split("/");
    const segment = toIdentityPathSegment(identity ?? "");
    return `profiles/${segment ?? ""}/${rest.join("/")}`;
  }
  return toIdentityPathSegment(id) ?? "";
}

export function watchesProfile(id: string) {
  return subscribers.has(displayKey(id));
}

export function subscribeToDisplay(id: string, listener: Listener) {
  if (!subscribers.size) setDisplayReporter(reportNetworkDisplay);
  const key = displayKey(id);
  const listeners = subscribers.get(key) ?? new Set<Listener>();
  subscribers.set(key, listeners);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      source.delete(key);
      subscribers.delete(key);
      if (!subscribers.size) setDisplayReporter(undefined);
    }
  };
}
export function profileDisplay(id: string) {
  const reads = source.get(displayKey(id));
  if (!reads) return undefined;
  return Array.from(reads.values()).includes("finalized")
    ? "finalized"
    : "completed";
}
export function reportNetworkDisplay(
  url: string,
  value: string | null | undefined
) {
  if (value !== "completed" && value !== "finalized") return;
  const detail = url.split("?")[0]?.split("/profiles/")[1];
  if (detail) {
    const detailKey = displayKey("profiles/" + detail);
    if (subscribers.has(detailKey)) {
      // Pages render together. A fresh second page must not clear a first
      // page that is still on finalized data. Retain only a page number.
      const page = /[?&]page=([1-9][0-9]{0,8})(?:&|$)/.exec(url)?.[1] ?? "1";
      setDisplaySource(detailKey, page, value);
      return;
    }
  }
  const match =
    /\/(identities|profiles)\/([^/?#]+)(?:\/(rep|cic)\/(overview|categories))?(?:\?|$)/.exec(
      url
    );
  if (!match?.[2]) return;
  const key = toIdentityPathSegment(match[2]);
  if (!key || !subscribers.has(key)) return;
  const endpoint = match[3] ? match[3] + "/" + match[4] : "identity";
  setDisplaySource(key, endpoint, value);
}
function setDisplaySource(key: string, endpoint: string, value: DisplaySource) {
  const reads = source.get(key) ?? new Map<string, DisplaySource>();
  if (reads.get(endpoint) === value) return;
  reads.set(endpoint, value);
  source.set(key, reads);
  subscribers.get(key)?.forEach((listener) => listener());
}
