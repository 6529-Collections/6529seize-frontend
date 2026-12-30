type Reporter = (url: string, source: string | null) => void;

let reporter: Reporter | undefined;

export function setDisplayReporter(next: Reporter | undefined) {
  reporter = next;
}

export function reportDisplayResponse(url: string, source: string | null) {
  reporter?.(url, source);
}

export type DisplayListener = (
  source: string | null,
  voteStamp?: string | null
) => void;

export function readDisplayResponse(
  url: string,
  headers: Headers,
  listener?: DisplayListener
) {
  const source = headers.get("X-6529-Display");
  reportDisplayResponse(url, source);
  listener?.(source, headers.get("X-6529-Vote-Stamp"));
}
