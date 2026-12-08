# API Docs

## Overview

`/tools/api` is the documentation site for the public 6529 API. It has guides
with `curl` and JavaScript examples, and an endpoint reference built from the
API's OpenAPI contract.

- Reading identities, public waves and NFT data needs no account or key.
- Requests that act for a profile need a wallet sign-in, which the
  Authentication guide covers.
- The reference covers the endpoints the guides use. The full specification
  stays on `https://api.6529.io/docs/`.

## Location in the Site

- Route: `/tools/api`
- Guides: `/tools/api/{guide}`, for example `/tools/api/authentication`
- Endpoint pages: `/tools/api/reference/{chapter}/{endpoint}`, for example
  `/tools/api/reference/identities/get-identity-by-key`

## Entry Points

- Open `API` in the `Builder Tools` group on `/tools`.
- Open `About -> Data & Developer Tools -> API` in the sidebar.
- Open `API` in the site footer.
- Open the builders link on `/about/tech/wallet-authentication`, which goes to
  `/tools/api/authentication`.
- Open `/tools/api` or any docs page URL directly.
- The 6529 Mobile app does not list `API` in its sidebar, About pages or
  `/tools`. The docs have no app navigation, so in the production app a link
  to `/tools/api` opens in the phone's web browser. The app sends it to
  `www.6529.io`, which redirects to `6529.io`; the app opens every host but
  its own in the browser.
- The site's `apple-app-site-association` file keeps `/tools/api` out of the
  app's universal links, so iOS does not open shared docs links in the app.

## Page Structure and Behavior

- The docs have their own layout: a sidebar of chapters, a search dialog and a
  dark theme. They do not show the app's header, sidebar or footer.
- The `API docs` title returns to `/tools/api`. In a web browser the docs have
  no link back to the rest of 6529.io; use the browser's back button.
- When 6529 Mobile shows the docs inside the app, a bar at the bottom has
  `Back to 6529`, which returns to the app page that linked there or else to
  the home page. In the production app the bar also has `Open in browser`.
- The header links to `Full reference (Swagger)`, `openapi.yaml` and
  `openapi.json` on `api.6529.io`.
- The sidebar has three chapters:
  - `Get started`: `Welcome`, `Make your first request` and `Key concepts`.
  - `Guides`: `Authentication`, `Track identities`, `Track 6529 NFTs`,
    `Find and read waves`, `Explore wave decisions` and `Chat in waves`.
  - `Reference`: endpoint pages grouped as `Authentication`, `Identities`,
    `Waves and Drops`, `Decisions` and `NFTs`.
- Search finds guides and endpoint pages.
- Endpoint pages are read-only. They show the method, path, parameters,
  request and response schemas and example responses, without a request
  playground.

## Using the Docs

1. Open `/tools/api`.
2. Follow `Make your first request` to look up an identity with one public
   `GET` request.
3. Read `Key concepts` for identities, waves, drops and the other terms the
   API uses.
4. Pick the guide for the task. Each step that calls the API links to the
   endpoint page for that call.
5. For an endpoint the docs do not cover, open `Full reference (Swagger)`.

## Common Scenarios

- Sign in a script with a wallet, refresh its session and sign out:
  `/tools/api/authentication`.
- Look up identities, rank the community and follow an identity's activity:
  `/tools/api/track-identities`.
- List The Memes, Gradients, Meme Lab, NextGen and ReMemes and find their
  owners: `/tools/api/track-nfts`.
- Rank waves and read their latest drops: `/tools/api/read-a-wave`.
- Read a decision's rules, entries, winners and votes:
  `/tools/api/explore-decisions`.
- Post chat drops that a wallet-granted device key signs, with media,
  mentions of identities and links to other waves: `/tools/api/chat-in-waves`.

## Edge Cases

- A docs URL with a trailing slash redirects to the URL without it.
- A path under `/tools/api` that is not a docs page or file answers a plain
  `Not Found` with status 404.
- On staging, the docs sit behind the team access gate like the rest of the
  site.

## Limitations / Notes

- The docs are in English only.
- The examples do not run on the page. Copy them into a terminal or script.
- The docs describe the production API at `https://api.6529.io`.

## Related Pages

- [API Tool Index](README.md)
- [Tools Index](feature-tools-index.md)
- [Signed Messages](../waves/drop-actions/feature-signed-messages.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [Docs Home](../README.md)
