# 6529 Approvals page

- Route: `/network/approvals`.
- Components: `app/network/approvals/page.tsx` and
  `app/network/approvals/ApprovalFlow.tsx`.
- Untranslated surface: every `approvals.*` message in
  `i18n/messages/approvals.en-US.json`. They cover the heading, the flow and
  its accessible name, the section copy, the link text, the screen-reader note
  on links that open in a new tab, and the table caption, headers and row
  labels. Also `pageMetadata.approvals.description`, and the About contents
  label and description in `i18n/messages/about.en-US.json`.
- Current fallback: only `en-US` exists. The page is a Server Component and
  resolves every message with `DEFAULT_LOCALE`, so every supported locale reads
  `en-US`.
- User impact: people in `en-GB`, `fr-FR`, `es-ES`, and `de-DE` contexts read
  the page in US English. The fixed dates inside the copy (`10 December 2026`
  and `30 November 2026`) are written out in the `en-US` messages and are not
  formatted for the locale. The block number is formatted with
  `formatInteger`, in `en-US`.
- Owner: frontend localization maintainers; tracked here as outstanding debt.
- Remediation: add locale dictionaries for these keys, resolve the locale for
  the page, and check that the flow cards and the table wrap without overlap in
  longer languages. The contract address, the code hash, `6529 Approvals`,
  `Safe`, `Sepolia`, `Solidity` and `MIT` stay as written in every language.
