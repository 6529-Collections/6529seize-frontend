# Frontend I18n and Localization Standard

## Target

The frontend must become translation-ready and locale-aware progressively. New
or touched user-facing UI should avoid hardcoded copy and should format
locale-sensitive values through approved helpers.

The initial locale set is:

- `en-US`: canonical source locale and default
- `en-GB`: English UK variant
- `fr-FR`: French
- `es-ES`: Spanish
- `de-DE`: German

Use BCP 47 locale identifiers. Treat "EN-UK" as `en-GB`.

Header search, artwork sharing, page sharing and device connection also
support Brazilian Portuguese
(`pt-BR`), Japanese (`ja-JP`), Simplified and Traditional Chinese (`zh-Hans`
and `zh-Hant`), Korean (`ko-KR`), Turkish (`tr-TR`) and Russian (`ru-RU`).
Keep the document and route locales on the five site-wide tags.

Use `useBrowserLocale("headerSearch")` for search and the `artworkShare` scope
for artwork sharing. Page sharing and device connection use
`usePageShareLocale()`, which calls `useBrowserLocale("pageShare", override)`.
Both sharing scopes give a supported route locale priority over the browser
preference. Set `lang` on each translated trigger and dialog, including
dialogs rendered through a portal.

Browser preferences apply in order. For each preference, use an exact match
or the single compatible language variant, such as `es-ES` for `es-MX`.
English defaults to `en-US` outside the UK. For Chinese, honor an explicit
script first. Otherwise use the region to select the script, such as
`zh-Hant` for `zh-TW`. Skip incompatible scripts.
Query parameters still require a supported site-wide tag.

### Shared catalogs

6529 Translate owns the English messages and overlays for all three catalogs.
The website bundles the following snapshots without a runtime connection to
the translation repository.

- [Header search](https://github.com/6529-Collections/6529-translate/tree/1754bdbd45a614461da9746b1f61190b7720867d/catalogs/header-search)
  in `i18n/catalogs/header-search/`
- [Artwork sharing](https://github.com/6529-Collections/6529-translate/tree/d7081dd05b916d7c9abb994c67d1f49adda97884/catalogs/artwork-share)
  in `i18n/catalogs/artwork-share/`
- [Page sharing and device connection](https://github.com/6529-Collections/6529-translate/tree/811fe17d937f75adf6b4d4a630911d5e0544220a/catalogs/page-share)
  in `i18n/catalogs/page-share/`

The artwork catalog also supplies four `saveToDevice` messages for saves to
the gallery or Downloads, denied access and other failures. Keep their English
registration in the save-to-device namespace and check that the dialog uses
its own locale for these messages.

Use the [project brief](https://github.com/6529-Collections/6529-translate/blob/main/BRIEF.md),
glossary, screen notes and example values for translation and review.
DeepSeek and Codex can prepare and review the initial translations. Check
meaning, product terms, parameters, plurals, spoken labels and narrow layouts.
Release through normal app checks. Speakers can submit corrections in
6529 Translate at any time.

Check the upstream manifest, run catalog checks, then copy the twelve locale
files and the `NOTICE` for the affected catalog from one commit. Update the
pinned link in that same change and preserve UK overrides in `en-GB` files.
Check the messages in the dialog.

The header search maintainers own the remaining English fallbacks.
The page index builds English titles and breadcrumbs with `DEFAULT_LOCALE`.
Localize that index and the advanced message search controls separately,
then check their language tags with a screen reader in mixed-language results.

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

Do not move the full app under `app/[lang]` as part of the first migration wave.
The first wave makes components message-backed and locale-format-ready.

Localized route prefixes can be introduced later route by route when the page
has message coverage, metadata policy, canonical links, and QA for supported
locales.

## Message And Fallback Policy

- `en-US` is the complete source dictionary.
- Other locale dictionaries may be partial during migration.
- Missing keys fall back to `en-US`.
- Missing fallback keys should fail loudly in development or tests when the
  helper supports it.
- Keep fallback debt visible in the page or workstream tracker.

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
  opened with `?locale=` wait for it before hydrating.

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

- Render with `en-US`, `en-GB`, `fr-FR`, `es-ES`, and `de-DE`.
- Check all 12 locales for header search, artwork sharing, page sharing and
  device connection. Verify `lang` separately on the translated region, any
  dialog rendered in a portal and the surrounding page.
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
