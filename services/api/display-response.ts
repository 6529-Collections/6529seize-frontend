type Reporter = (url: string, source: string | null) => void;

let reporter: Reporter | undefined;

export function setDisplayReporter(next: Reporter | undefined) {
  reporter = next;
}

export function reportDisplayResponse(url: string, source: string | null) {
  reporter?.(url, source);
}
