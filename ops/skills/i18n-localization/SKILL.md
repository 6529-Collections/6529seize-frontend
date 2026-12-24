---
name: i18n-localization
description: Implement, audit, or review progressive 6529 frontend internationalization and localization work. Use when extracting user-facing copy, adding message dictionaries, locale-aware date or number formatting, translated accessible names, locale fallbacks, or PR feedback about i18n/l10n.
---

# Internationalization and localization

## Workflow

1. Read `ops/standards/frontend-i18n-localization.md`.
2. Confirm the touched surface and whether an i18n path already exists nearby.
3. Use `en-US` as the source and fallback. Check the 74 browser locales
   in `MESSAGE_LOCALES`. Only `en-US`, `en-GB`, `fr-FR`, `es-ES` and `de-DE`
   are valid explicit route tags.

   - Verify `useBrowserLocale()` and the affected `headerSearch`, `artworkShare`
     or `pageShare` controls. Check both Share and Connect Device with
     `usePageShareLocale()`. A supported page locale takes priority over
     browser preferences for sharing. Search follows the browser.
   - Check feature translations before editing a sitewide translation.
     Feature messages take priority. Keep UK English overrides separate.
   - Check `lang` and `dir` on the translated region, the page and dialogs
     rendered through portals. Switch from Arabic, Hebrew, Persian or Urdu
     to English and back. Confirm that navigation mirrors and wallet
     addresses stay left to right.
   - Give AI reviewers the project brief from 6529 Translate. Speakers can
     submit corrections there.

4. Extract visible copy and accessible names together. Include button text,
   tabs, labels, placeholders, tooltips, empty states, validation messages,
   error text, and `aria-label` values.
5. Use message keys based on product meaning. Avoid sentence fragments and
   string concatenation. When the feature already has a namespace in
   `i18n/namespaces/`, add new `en-US` copy to it and import that namespace
   from each browser module that uses its keys; see "Dictionary Loading" in
   the standard.
6. Route dates, numbers, percentages, relative time, and locale-sensitive
   sorting through repo helpers when available.
7. Fall back to `en-US` for missing messages. Record the page, locale and
   message ID for each remaining fallback in the PR.
8. Verify every supported locale for wrapping, formatting, missing-key behavior,
   and accessible labels.

## Migration Boundaries

- Do not introduce a broad i18n dependency unless the task explicitly requires
  it or the existing wrapper is no longer sufficient.
- Do not move the full App Router tree under `app/[lang]` during component-level
  migration work.
- Do not translate user-generated content unless the feature explicitly calls
  for it.

## Validation

Prefer focused checks:

```bash
6529 run lint:changed
6529 run typecheck:changed
6529 run check:changed
```

For visible UI, test browser language changes and fallback on the affected
route. Check all 74 browser locales and, where supported, the five explicit
route tags. Verify that browser-only tags cannot override the page through
`?locale=`.
