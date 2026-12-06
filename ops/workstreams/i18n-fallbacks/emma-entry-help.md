# EMMA entry and help locale fallback

- Routes: `/emma`, `/emma/help`, and the `/emma/plans` header.
- Source: `i18n/messages/emma.en-US.json`; visible copy and accessible names use
  the shared message system with `DEFAULT_LOCALE`.
- `en-GB`, `fr-FR`, `es-ES` and `de-DE` fall back to English. These routes have
  no locale switcher. The plan and editor controls stay in English, including
  the names and tooltips of the CSV actions in the review airdrop rows:
  - `Download {asset} CSV` and `Download CSV`
  - in the phone apps, `Save or share {asset} CSV` and `Save or share`
  - in apps that save to the phone, also `Share {asset} CSV` and `Share`

  A name and its tooltip share the EMMA namespace, so they fall back to English
  together.

- User impact: every route stays readable in English, with no translations yet.
- Owner: frontend localization maintainers.
- Follow-up:
  1. Add reviewed translations.
  2. Replace the `DEFAULT_LOCALE` call sites with the locale resolved for the
     user or the request.
  3. Check text wrapping and accessible labels in every supported locale.

  The help copy, including the TDH threshold wording, stays as written until a
  separate review of the policy copy.
