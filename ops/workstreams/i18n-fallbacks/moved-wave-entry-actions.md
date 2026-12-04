# Moved-wave entry actions localization fallback debt

- Routes/components: an entry's own page and the wave view under `/waves`
  (`components/waves/drop/SingleWaveDrop.tsx`,
  `components/utils/button/WaveDropDeleteButton.tsx`,
  `components/drops/view/item/options/delete/DropsListItemDeleteDropModal.tsx`,
  `components/waves/drops/WaveDropMobileMenuDelete.tsx`,
  `components/brain/my-stream/editPostRequest.ts`) and the vote and entry
  writers' refusals (`lib/waves-move/writeCheck.ts`).
- Untranslated surface: `wavesMove.writeCheck.checking`,
  `wavesMove.writeCheck.unavailable`, `wavesMove.entryEditLocked`,
  `waves.drop.actions.deleteDrop`, `waves.drop.actions.deletePost`,
  `waves.drop.actions.withdrawEntry` and `waves.drop.actions.delete.*` (the
  delete and withdrawal dialog, mobile menu labels and their toasts).
- Current fallback: these keys exist only in `en-US`; `en-GB`, `fr-FR`,
  `es-ES` and `de-DE` fall back to the reviewed `en-US` messages.
- User impact: users in those locales see English delete, withdrawal and
  "checking whether this wave moved" copy on the entry page and in the wave
  view.
- Owner/follow-up: frontend Wave UI localization follow-up.
- Remediation: add reviewed entries to the partial locale catalogs and check
  the dialog, mobile menu and toast wrapping and accessible names at desktop
  and mobile widths.
