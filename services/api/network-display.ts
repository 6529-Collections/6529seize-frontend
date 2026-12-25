import { setDisplayReporter } from "./display-response";
import { toIdentityPathSegment } from "./identity-path-segment";

type DisplaySource = "completed" | "finalized";
type Listener = () => void;
// Only mounted profile headers and dialogs subscribe. Retain no URLs, API data,
// credentials or query parameters. SSR never shares state between visitors.
const subscribers = new Map<string, Set<Listener>>();
const source = new Map<string, Map<string, DisplaySource>>();

const givenReaders = new Map<string, number>();

// Received and given queries can refresh in either order. Preserve both
// results while the profile is open, including across cached tab switches.
export function observeGivenRatings(id: string, matter: "rep" | "cic") {
  const key = displayKey(id);
  const scope = key + "/" + matter;
  const count = givenReaders.get(scope) ?? 0;
  givenReaders.set(scope, count + 1);
  const notify = () => subscribers.get(key)?.forEach((listener) => listener());
  if (!count) notify();
  return () => {
    const remaining = (givenReaders.get(scope) ?? 1) - 1;
    if (remaining) givenReaders.set(scope, remaining);
    else {
      givenReaders.delete(scope);
      notify();
    }
  };
}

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
  const key = displayKey(id);
  const reads = source.get(key);
  if (!reads) return undefined;
  let result: DisplaySource | undefined;
  for (const [endpoint, value] of reads) {
    const [matter, direction] = endpoint.split("/");
    if (direction === "given" && !givenReaders.has(key + "/" + matter))
      continue;
    if (value === "finalized") return value;
    result = value;
  }
  return result;
}
export function reportNetworkDisplay(
  url: string,
  value: string | null | undefined
) {
  if (value !== "completed" && value !== "finalized") return;
  const page = /[?&]page=([1-9][0-9]{0,8})(?:&|$)/.exec(url)?.[1] ?? "1";
  const detail = url.split("?")[0]?.split("/profiles/")[1];
  if (detail) {
    const detailKey = displayKey("profiles/" + detail);
    if (subscribers.has(detailKey)) {
      // Pages render together. A fresh second page must not clear a first
      // page that is still on finalized data. Retain only a page number.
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
  const direction = /[?&]direction=outgoing(?:&|$)/.test(url)
    ? "given"
    : "received";
  const endpoint = match[3]
    ? [match[3], direction, match[4], page].join("/")
    : "identity";
  setDisplaySource(key, endpoint, value);
}
function setDisplaySource(key: string, endpoint: string, value: DisplaySource) {
  const reads = source.get(key) ?? new Map<string, DisplaySource>();
  if (reads.get(endpoint) === value) return;
  reads.set(endpoint, value);
  source.set(key, reads);
  subscribers.get(key)?.forEach((listener) => listener());
}

// A replacement block can remove the last category page. Only a successful
// refresh of the whole list tells us which page warnings no longer apply.
export function trimRepCategorySources(
  id: string,
  direction: "incoming" | "outgoing",
  lastPage: number
) {
  const key = displayKey(id);
  const reads = source.get(key);
  if (!reads) return;
  const side = direction === "outgoing" ? "given" : "received";
  const prefix = `rep/${side}/categories/`;
  const size = reads.size;
  for (const endpoint of reads.keys()) {
    if (
      endpoint.startsWith(prefix) &&
      Number(endpoint.slice(prefix.length)) > lastPage
    )
      reads.delete(endpoint);
  }
  if (reads.size !== size)
    subscribers.get(key)?.forEach((listener) => listener());
}
