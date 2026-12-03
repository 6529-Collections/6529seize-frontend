# 6529 Desktop download pages

- Routes: `/desktop`, `/desktop/guide`, `/desktop/known-issues`,
  `/desktop/releases`, and the plain-text 404 and 503 bodies of
  `/desktop/download/...`.
- Components: `app/desktop/`, `components/desktop-page/`, and the shared
  `components/release-section/` pieces they render.
- Untranslated surface: all copy, in the `desktop-download` namespace
  (`i18n/messages/desktopDownload.en-US.json`), including the Markdown guide
  and known issues, navigation, notice, file table labels, release history,
  empty and failure states, and the download route's response bodies.
- Current fallback: only `en-US` exists. The pages resolve every message with
  `DEFAULT_LOCALE`, so every supported locale reads `en-US`.
- User impact: people in `en-GB`, `fr-FR`, `es-ES`, and `de-DE` contexts read
  the test-release pages in US English.
- Owner: frontend localization maintainers; tracked here as outstanding debt.
- Remediation: once 6529 Desktop leaves test status, add locale dictionaries
  for the namespace, pass the request locale to the pages and the download
  route, and format dates and sizes through `i18n/format.ts`. File names,
  commands, the publisher name and the signing key's address stay as written
  in every language. The `releases.json` routes' bodies are protocol text for
  the app and are not translated.
