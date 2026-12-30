export const ISOLATED_ARTWORK_SANDBOX = "allow-scripts";

/** Only for srcDoc in a scripts-only sandbox. Never return a navigable URL. */
export function isolatedArtworkDocument(html: string) {
  const policy = [
    "default-src 'none'",
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "script-src 'unsafe-inline'",
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "media-src data: blob:",
    "font-src data:",
    "frame-src 'none'",
    "worker-src 'none'",
  ].join("; ");
  return (
    '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '"><meta name="referrer" content="no-referrer">' +
    html
  );
}
