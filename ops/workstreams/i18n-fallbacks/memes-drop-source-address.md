# Memes submission source address

- Component: `components/waves/drop/MemesDropSourceAddress.tsx`, in the
  details of a Memes submission whose artwork is interactive HTML stored at
  an Arweave or IPFS address.
- Untranslated surface: the `drop.sourceAddress.*` messages (heading,
  description, `Copy` button and its accessible name, and the copied,
  unconfirmed and failed status messages).
- Current fallback: the keys exist only in `i18n/messages/en-US.ts`. The
  component resolves them with the browser locale, so other supported locales
  fall back to `en-US`.
- User impact: people in `en-GB`, `fr-FR`, `es-ES`, and `de-DE` contexts see
  the section, its button and its copy feedback in US English.
- Owner: frontend localization maintainers; tracked here as outstanding debt.
- Remediation: add the `drop.sourceAddress.*` keys to each supported locale
  dictionary and check the button's accessible name and the live status
  message in each locale. The address itself stays as stored.
