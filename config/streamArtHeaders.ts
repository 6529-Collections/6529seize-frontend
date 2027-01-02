// The Stream art route serves on-chain files, SVG included, from the app's own
// origin. A response opened directly is an inert, sandboxed document. Next.js
// keeps a header from `headers()` over the same header set by a route handler,
// so this entry (listed after the site-wide policy) is what applies; the route
// sets the same value for completeness.
//
// `img-src data:` and `style-src 'unsafe-inline'` keep an SVG's embedded images
// and styles. `sandbox` without `allow-scripts` keeps the document script-free
// and gives it an opaque origin.
const STREAM_ART_PATH = "/api/stream/art/:path*";

export const STREAM_ART_CONTENT_SECURITY_POLICY =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox";

export const streamArtHeaders = {
  source: STREAM_ART_PATH,
  headers: [
    {
      key: "Content-Security-Policy",
      value: STREAM_ART_CONTENT_SECURITY_POLICY,
    },
  ],
};
