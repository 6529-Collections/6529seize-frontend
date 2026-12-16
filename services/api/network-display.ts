type DisplaySource = "completed" | "finalized";
type Listener = () => void;
// Only currently mounted profile headers subscribe. Retain no URLs, API data,
// credentials or query parameters. SSR never shares state between visitors.
const subscribers = new Map<string, Set<Listener>>();
const source = new Map<string, DisplaySource>();
export function subscribeToDisplay(id: string, listener: Listener) {
  const key = encodeURIComponent(id.toLowerCase());
  const listeners = subscribers.get(key) ?? new Set<Listener>();
  subscribers.set(key, listeners);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      source.delete(key);
      subscribers.delete(key);
    }
  };
}
export function profileDisplay(id: string) {
  return source.get(encodeURIComponent(id.toLowerCase()));
}
export function reportNetworkDisplay(
  url: string,
  value: string | null | undefined
) {
  if (value !== "completed" && value !== "finalized") return;
  const key = /\/identities\/([^/?#]+)(?:\?|$)/.exec(url)?.[1];
  if (!key || !subscribers.has(key) || source.get(key) === value) return;
  source.set(key, value);
  subscribers.get(key)?.forEach((listener) => listener());
}
