# Sidebar Navigation I18n Fallback Debt

## Sidebar and page search

The shared sidebar uses the current interface language for section labels,
group headings, links and navigation landmarks. Link destinations, group
IDs and visibility checks stay the same when the language changes. Page
search also accepts English titles and breadcrumb queries. It shows one
result per visible route.

Drop Forge, Craft Claims and Launch Claims use English constants. Their
search breadcrumbs follow the interface language. Add approved navigation
keys to 6529 Translate before localizing these titles. Preserve the existing
Drop Forge permission checks for each destination.

## Wave pin controls

- Component: `BrainLeftSidebarWavePin`; internal viewer-change errors in
  `usePinnedWavesServer`.
- Untranslated surface: pin/unpin accessible names, tooltips, limit feedback,
  and error messages now use `waves.sidebar.pinControl.*` source messages.
- Current fallback: the button follows browser locale; missing translations in
  `en-GB`, `fr-FR`, `es-ES`, and `de-DE` resolve to `en-US`. Internal error details
  use the canonical `en-US` message. The pin limit uses locale-aware formatting.
- User impact: these controls and errors remain English in non-source locales.
- Owner/follow-up: Waves UI maintainers and the frontend i18n migration workstream.
- Remediation path: add reviewed translations for the pin-control message keys
  and localize internal error details when the shared error surface is migrated.
