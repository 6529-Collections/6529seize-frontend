# 6529 Apps page

- Route: `/about/6529-apps`.
- Components: `components/apps/AppsPage.tsx`,
  `components/apps/DesktopAppDownloads.tsx` and
  `components/apps/MobileAppDownloads.tsx`.
- Untranslated surface: the page's `apps.metadata.*`, `apps.mobile.*`,
  `apps.newDesktop.*`, `apps.desktop.*`, `apps.validator.*` and `apps.ai.*`
  copy in `i18n/messages/about.en-US.json`, including the card titles and
  descriptions, the `Recommended` and
  `Being retired` labels, the 6529 Desktop known-issues link and its
  accessible name, store and download accessible names, and download loading
  and error states.
- Current fallback: only `en-US` exists. The page resolves every message with
  `DEFAULT_LOCALE`, so every supported locale reads `en-US`.
- User impact: people in `en-GB`, `fr-FR`, `es-ES`, and `de-DE` contexts read
  the Apps page, including the 6529 Desktop Classic retirement notice, in US
  English.
- Owner: frontend localization maintainers; tracked here as outstanding debt.
- Remediation: add locale dictionaries for these keys, pass the browser
  locale to the page and its download components, and check that the status
  labels and the Classic notice wrap without overlap in longer languages.
  Product names (6529 Desktop, 6529 Desktop Classic, 6529 Mobile) and 6529.io
  stay as written in every language.
