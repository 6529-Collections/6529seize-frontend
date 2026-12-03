# API Authentication and Media Drop Flow

## Overview

`/tools/api` is a read-only guide for the 6529 REST API.

- It links to the full external-client API authentication guide.
- It explains the short native/script wallet-signature authentication
  quickstart (`session-nonce -> sign -> session-login -> access_token`).
- It shows a signed chat drop quickstart and a multipart media upload example.
- It defines key API terms used in routes and payloads.
- It links to the full external API reference: `https://api.6529.io/docs/`.

## Location in the Site

- Route: `/tools/api`
- Web sidebar path: `About -> Data & Developer Tools -> API`
- Native app sidebar path: `About -> Data & Developer Tools -> API`
- Footer link: `API`

## Entry Points

- Open `API` from Tools navigation.
- Open `/tools/api` directly.
- Open `/tools/api/authentication` from the authentication callout or
  quickstart link when you need refresh, logout, and security notes.
- Open `API` from the site footer.

## User Journey

1. Open `/tools/api`.
2. Follow **Post a signed chat drop** at the top of the page. Open the signing
   format for request details or expand **Node.js example** for a runnable
   download.
3. Open the full API authentication guide if you need more than the quickstart.
4. Use the multipart example if the drop includes an upload.
5. Follow the external API docs for endpoint-level details beyond the examples
   shown on this page.

## Page Structure and Behavior

- The page is static content. It does not execute API calls.
- It has sections for posting a signed chat drop, wallet authentication,
  API terminology, and multipart media upload.
- The signed chat drop example has a download link. The multipart upload
  snippet has a `Copy` button with temporary `Copied!` feedback.
- The introduction includes an inline note that some routes are still
  undocumented.

## Authentication Quickstart Flow

The `/tools/api` example is intentionally short and external-client oriented.
The fuller guide lives at `/tools/api/authentication`.

1. Request a native session nonce:
   - `GET https://api.6529.io/api/auth/session-nonce?signer_address=<address>&client_type=native&chain_id=1`
2. Read `signable_message` and `server_signature` from the response.
3. Sign `signable_message` exactly with the same wallet private key.
4. Login:
   - `POST https://api.6529.io/api/auth/session-login`
   - JSON body: `client_type`, `client_address`, `client_signature`,
     `server_signature`
5. Read `access_token` from the login response.
6. Call protected routes with `Authorization: Bearer <access_token>`.
   - The snippet uses `GET https://api.6529.io/api/feed` as the example.

### Session Message Note

- The returned `signable_message` is the only text the wallet should sign.
- Do not trim, normalize, rebuild, JSON-stringify, or sign a `nonce` field.

## Signed Chat Drop Quickstart

Sign every drop you send to 6529.io. The guide covers wallet sign-in,
registration of an Ed25519 posting key, sending a `CHAT` drop with
`device_signature`, and verification with `GET /api/drops/{dropId}/signed-events`.
The API reference defines the signed grant and event fields for implementations
in any language.

The optional download at `/tools/api/signed-chat-drop.mjs` uses the Node.js
source from `POST /drops` in the synced OpenAPI spec. It runs the whole flow
and verifies the stored signature.

Use Node.js 22 or later and run `npm install ethers@6` next to the downloaded
script. Set `BOT_WALLET_PRIVATE_KEY`, `WAVE_ID`, and `DROP_TEXT` in `.env`,
then run `node --env-file=.env signed-chat-drop.mjs`. The bot's profile needs
chat permission in the target wave.

## Multipart Media-Drop Example Flow

1. Authenticate first and keep the bearer token.
2. Read local file bytes.
3. Derive MIME type from file extension (`content_type`).
4. Start multipart upload:
   - `POST https://api.6529.io/api/drop-media/multipart-upload`
   - Body: `file_name`, `content_type`
5. Request an upload URL for a part:
   - `POST https://api.6529.io/api/drop-media/multipart-upload/part`
   - Body: `upload_id`, `key`, `part_no`
6. Upload bytes to the returned `upload_url` with `PUT`.
   - Send file bytes and content type.
   - Do not send API bearer auth to the S3 upload URL.
7. Save the returned part `ETag` and strip wrapping quotes.
8. Complete multipart upload:
   - `POST https://api.6529.io/api/drop-media/multipart-upload/completion`
   - Body: `upload_id`, `key`, `parts: [{ part_no, etag }]`
9. Add `{ url: media_url, mime_type }` to `parts[0].media` before signing the
   drop.

### Media-Drop Payload Notes

- The snippet uses one part (`part_no = 1`) for readability.
- Large files can be split and uploaded as multiple parts.
- The Memes Main Stage accepts binary `.glb` models, not JSON `.gltf` files,
  and the UI verifies the GLB v2 binary header before upload. The API verifies
  the completed S3 object is no larger than `250 MB` when the drop is created.
  This applies to API clients as well as the site UI.
- The upload snippet expects `token` from the external authentication flow.

## Key Terms in the Page

- Identity: one or more Ethereum addresses representing a user.
- Profile: user properties linked to an identity.
- Brain: 6529 social namespace that contains waves.
- Wave: channel/chat space with its own participation rules.
- Drop: message in a wave (`CHAT`, `PARTICIPATORY`, `WINNER`).
- Groups: identity filters used for access and discovery (for example TDH, REP,
  NIC).
- REP: reputation signal.
- NIC: trust signal.

## Current Contract Highlights

- The public API schema now exposes wave participation
  `submission_strategy` data in wave create/read/update payloads, alongside the
  existing scope, media, metadata, signature, terms, and period rules.
- Wave update payloads now document stricter immutability around wave type and
  existing participation strategy values, so API clients should preserve those
  fields unless they are intentionally resubmitting the current server values
  unchanged.
- Drop responses can now enrich `metadata[]` entries with `resolved_profile`
  when a metadata row maps to a profile, so clients no longer need to assume
  metadata is always just raw key/value text.
- Memes mint stats responses now expose explicit `mint_count`,
  `subscriptions_count`, and `total_count` counters in per-mint rows, totals,
  and yearly rollups.
- Use the external API docs for endpoint-level request/response details beyond
  the examples shown on `/tools/api`.

## Common Scenarios

- Open the API authentication guide before building or maintaining an external
  wallet-signature login flow.
- Review the quickstart flow when you only need the basic bearer-token steps.
- Copy the multipart example while wiring media upload and drop creation in a
  Node.js script. Use the signed chat drop example for the post.
- Check the current contract highlights when generated clients or API payloads
  gain new wave-participation, metadata, or mint-stats fields.

## Edge Cases

- `/tools/api` is a static guide, so it does not confirm runtime API health or
  credentials.
- The snippets use simplified examples for readability and omit some production
  hardening, such as full response-status handling in the auth example.
- Copy-button feedback depends on browser clipboard support.

## Failure and Recovery

- Route-level loading, empty, and API-error states do not apply; the route is
  static documentation.
- If clipboard access is blocked, `Copy` may not switch to `Copied!`.
- The auth snippet parses JSON directly and does not guard with `response.ok`.
  Add status checks in production scripts.
- The multipart snippet throws on non-OK responses for:
  `multipart-upload`, `multipart-upload/part`, S3 `PUT`,
  and `multipart-upload/completion`.
- If a multipart part fails, retry failed part uploads, then retry completion.
- If the upload completes and the drop fails with a retryable error, reuse
  the same `media_url` in the drop payload.
- If `/api/drops` returns `403 DEVICE_SIGNATURE_REQUIRED`, sign the post with
  a registered device grant before retrying.

## Limitations / Notes

- The API tools localization follow-up covers the English literals in the
  introduction, terminology, and older media instructions. The quickstart
  renders message-backed `en-US` copy for all visitors.
- The signed post and multipart upload examples are for Node.js.
- The auth example is for external native/script clients. First-party browser
  session internals are not covered by the quickstart.
- The media snippet uses `node-fetch`, `fs/promises`, `path`, and
  `mime-types`.
- Some API routes are still undocumented; use the external API docs for broader
  endpoint coverage.

## Related Pages

- [API Tool Index](README.md)
- [API Authentication](feature-api-authentication.md)
- [Signed Posts](../waves/drop-actions/feature-signed-messages.md)
- [Block Finder](feature-block-finder.md)
- [Memes Subscriptions Report](feature-memes-subscriptions-report.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [Docs Home](../README.md)
