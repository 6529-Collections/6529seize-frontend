# Frontend internationalization and localization

## Choosing a locale

When you change a control, translate its visible text and accessible name
together. Use the same locale to format dates, numbers and other values.

### Browser and page languages

Use `useBrowserLocale()` for controls that follow browser preferences. The
74 entries in `MESSAGE_LOCALES` also apply to the document language after
hydration. Use BCP 47 tags.

- The five tags in `SUPPORTED_LOCALES` work in browser preferences and as
  explicit `?locale=` values on routes that support them. They are US English
  (`en-US`, the source and default), UK English (`en-GB`), French (`fr-FR`),
  Spanish (`es-ES`) and German (`de-DE`).
- Browser preferences also support Brazilian Portuguese (`pt-BR`), Japanese
  (`ja-JP`), Simplified Chinese (`zh-Hans`), Traditional Chinese (`zh-Hant`),
  Korean (`ko-KR`), Turkish (`tr-TR`) and Russian (`ru-RU`).
- Arabic (`ar`), Hebrew (`he-IL`), Persian (`fa-IR`) and Urdu (`ur-PK`) use the
  browser preference or picker. Regional Arabic tags such as `ar-EG` select
  `ar`. Follow the loaded locale for reading direction in the document and
  portals. Use logical offsets for navigation. Isolate wallet addresses with
  `dir="ltr"` and mixed-language names with `dir="auto"`. Preserve actual
  addresses and signing bytes.
- The picker lists every entry in `MESSAGE_LOCALES` by its native name.
  For example, a browser that requests Punjabi in the Arabic script should
  continue to its next preference instead of receiving Gurmukhi.

In `i18n/locales.ts`, `SupportedLocale` aliases `MessageLocale`. Both types
cover the full picker. For explicit page choices, use `RouteLocale` and
`isSupportedLocale()`. They use the five tags in `SUPPORTED_LOCALES`.
Use `en-GB` for UK English. An unsupported query value cannot select a
browser-only locale.

Header search uses `useBrowserLocale("headerSearch")`. Artwork sharing uses
`useBrowserLocale("artworkShare", override)`. Page sharing and device
connection use `usePageShareLocale()`, which calls
`useBrowserLocale("pageShare", override)`. Both sharing scopes give a
supported page locale priority over the browser preference. Set `lang` on
each translated trigger and dialog, including dialogs rendered in a portal.

Browser preferences apply in order. For each preference, use an exact match
or the single compatible language variant, such as `es-ES` for `es-MX`.
English defaults to `en-US` outside the UK. Generic Norwegian (`no`) selects
Bokmål (`nb-NO`). For Nynorsk (`nn`), try the next preference.
For Chinese, honor an explicit script first. Otherwise use the region to
select the script, such as `zh-Hant` for `zh-TW`. Skip incompatible scripts.

### Shared catalogs

Contribute shared UI text, including US English and UK overrides, in
[6529 Translate](https://github.com/6529-Collections/6529-translate).
The [translation lock](../../i18n/catalogs/translation-lock.json) pins one
commit for sitewide messages, header search, artwork sharing and
page sharing. These files ship with the frontend. Neither the app nor its
build fetches translations or needs a separate checkout.

When you introduce a new US English ID, choose its frontend root or feature
namespace as described below. Keep the registration and the upstream change
together in the consuming frontend PR. In 6529 Translate, cover every
non-English locale in `MESSAGE_LOCALES`. Review UK English separately. A UK
entry can match the US text. Missing UK entries use the US source. Consult the
[project brief](https://github.com/6529-Collections/6529-translate/blob/main/BRIEF.md),
glossary and screen notes before translation or review. Speakers can submit
corrections there at any time. Check product terms, placeholders, plurals
and spoken labels. An imported entry can still need linguistic review.

For an update, check the upstream review manifest and run the catalog tests
there. Select its full commit SHA and run the following commands from the
frontend checkout.

```sh
6529 exec node scripts/translations/sync.cjs --write <local-translate-repo> <full-commit>
6529 exec node scripts/translations/sync.cjs --check <local-translate-repo> <full-commit>
6529 exec node scripts/translations/sync.cjs --check
```

The tool reads Git objects from the selected commit. It stages a temporary
copy and verifies the assembled dictionaries before changing frontend files.
The first two commands need the local 6529 Translate repository. The final
check and the translation pin test use only the frontend snapshot. Never
refresh the lock by hand. Review the generated diff and commit the snapshot
and lock together. Verify changed labels, spoken names and narrow layouts in
the affected screens.

Keep the English source split across the root and feature namespaces. The
artwork catalog owns four native save outcomes registered by the save-to-device
namespace. Sitewide overlays omit keys already in a dedicated catalog or an
existing typed or JSON dictionary. Keep each ID in one place. A computed
literal that cannot be updated unambiguously needs an explicit keyed string
in its owning module. Remove retired native UK entries when the upstream
catalog returns to US inheritance. Run the sync again after such registration
changes. For protected fragments, the upstream slot bindings must match the
trusted US source in the frontend. Never edit a link, command or markup
through a translation.

Sidebar sections and page search results follow the selected interface
language. Preserve section keys, group IDs and route paths across language
changes. Use the same visibility checks for translated results and English
search aliases. Keep English titles and breadcrumbs searchable by route.
Check the title and breadcrumb language tags independently on mixed-language
results, including the English Drop Forge titles.

## Applies To

- Visible app copy, headings, buttons, tabs, labels, placeholders, tooltips,
  empty states, loading states, errors, validation messages, and metadata.
- Non-visible accessible names and descriptions such as `aria-label`, `alt`,
  screen-reader-only text, and status messages.
- Dates, times, numbers, currencies, percentages, relative time, pluralization,
  list formatting, and locale-sensitive sorting.

User-generated content should remain in the user's authored language unless a
specific translation feature is added.

## New PR Requirements

- Do not add new hardcoded user-facing strings in React components when an i18n
  path exists for the touched area.
- Store message source text under the app's approved i18n message structure.
- Use stable message keys that describe product meaning, not English wording.
- Use interpolation for dynamic values. Do not concatenate translated fragments
  into sentences.
- Keep accessible names in the same message system as visible labels.
- Use locale-aware helpers for dates, times, numbers, percentages, relative
  time, lists, and sorting.
- Design for longer translated text. UI must wrap or resize without overlap.
- Avoid text embedded in images unless the image is content and an accessible
  text alternative is supplied.
- Keep untranslated locales functional through documented fallback to `en-US`.
- Keep language declarations truthful (WCAG 3.1.1, 3.1.2). The root layout
  declares `en-US`, the locale the server renders, on `<html lang>`;
  `DocumentLanguage` in `Providers` moves it to the browser locale after
  hydration, in step with `useBrowserLocale`. A page that renders content in
  another locale, such as a route opened with `?locale=`, sets `lang` on that
  content instead of changing the document language. Do not set
  `document.documentElement.lang` elsewhere.

## Progressive Routing Policy

Keep existing URLs when you move a component’s copy into a dictionary.
Format values in that component without moving the app under `app/[lang]`.

Localized route prefixes can be introduced later route by route when the page
has message coverage, metadata policy, canonical links, and QA for supported
locales.

## Message And Fallback Policy

- `en-US` is the complete source dictionary.
- Other locale dictionaries may be partial during migration.
- Missing keys fall back to `en-US`.
- Missing fallback keys should fail loudly in development or tests when the
  helper supports it.
- List any remaining English fallbacks by page and message ID in the PR.

### Dictionary Loading

- `en-US` copy is split into a root dictionary and feature namespaces.
  `i18n/messages/en-US.ts` is the root dictionary, which every client bundle
  includes. A feature namespace, `i18n/namespaces/<name>.ts`, holds copy that
  only some pages need and ships only with the modules that import it.
  `i18n/messages/en-US.complete.ts` combines both. Server rendering registers
  the complete dictionary, so server output never depends on namespace
  imports.
- A module that can run in a browser (a `"use client"` module or anything it
  imports) and uses a namespace's keys imports that namespace for its side
  effect: `import "@/i18n/namespaces/network-tdh";`. This includes composed
  keys such as `` `network.tdh.${id}` ``.
  `__tests__/i18n/messageNamespaces.test.ts` enforces it.
- Translate namespace copy in a server component and pass the text to client
  components. Do not pass a namespace key from a server component to a client
  component: the browser has not registered it.
- Add copy to the namespace of the feature that renders it. Copy for the root
  layout, header, sidebar or every page belongs in the root dictionary: a
  namespace that one of those imports ships to every page again.
- If a browser still meets an unregistered key, it logs a console error,
  renders no text for that key and loads the complete dictionary in the
  background. Treat that console error as a bug.
- Browsers load each other locale's dictionary on demand through
  `@/i18n/localeDictionaries`; server rendering has every locale synchronously.
- Read copy only through `t()` and `tRich()` from `@/i18n/messages`. Do not
  import a locale dictionary such as `@/i18n/messages/de-DE`, or the complete
  `@/i18n/messages/en-US.complete`, from app code: that puts it back in the
  client baseline.
- Until a locale's dictionary loads, `t()` returns `en-US` copy, never a key.
  `useBrowserLocale` switches only after the dictionary arrives, and pages
  opened with a supported `?locale=` wait for it before hydrating. If a new
  browser dictionary fails to load, keep the previous language.
- Use `getMessageLocale` for the `lang` of a label that can fall back to
  English. Mark static English sections with their actual language too.

## Formatting Policy

Use native `Intl` through repo helpers before adding a larger i18n dependency.
Helpers should cover:

- date and time
- relative time
- integers, decimals, compact numbers, and percentages
- currency only when the product explicitly knows currency semantics
- locale-sensitive compare and sorting

Do not use `toLocaleString()` directly in newly touched UI when a repo helper is
available.

### Dates And Time Zones

- Use IANA zones through `Intl`. Do not hard-code UTC offsets or DST rules.
- Keep instants in UTC. Serialize with `toISOString()`.
- A date-only value ("YYYY-MM-DD") is a calendar date, not an instant. Format it
  with `formatDate` from `@/i18n/format`: it prints the same day in every zone
  and ignores any `timeZone` option. Never build a `Date` from it and format
  that in the viewer's zone, which shows the previous day west of UTC.
- Format an instant with an explicit `timeZone` whenever the meaning needs one:
  a UTC-published day (`formatUtcDate`), a labelled UTC time, or a named zone.
  Server Components must always do so, because the server's zone is not the
  viewer's and can differ between environments.
- Without an explicit zone, an instant renders in the viewer's zone. Render that
  only on the client after mount, or accept it on routes that are never
  prefetched on the server.
- Test zone-sensitive code in several zones; see
  [CONTRIBUTING.md](../../CONTRIBUTING.md#time-zones-in-tests).

## Verification

For each migrated page or component:

- Verify all 74 browser preferences separately from the five explicit route
  tags. Test delayed dictionary loading, preference changes and a missing
  translation. Check that a page or dialog override leaves the document
  language unchanged. Inspect `lang` on the translated region, any dialog
  rendered in a portal and the surrounding page.
- Check that long labels wrap without overlap or clipped buttons.
- Check that accessible labels translate or fall back consistently.
- Check that dates, numbers, and sorted labels follow the selected locale.
- Confirm missing translations fall back to `en-US` without crashing.
- Run focused changed-file checks and browser verification for visible UI.

## Exceptions

Record exceptions for untranslated or not-yet-localized areas with:

- route or component
- untranslated surface
- current fallback behavior
- user impact
- owner or follow-up issue
- expected remediation path
