# Moved-wave settings localization fallback debt

- Routes/components: a moved wave's Configuration panel and header rename
  under `/waves` (`components/waves/specs/useWaveSettingUpdater.ts`,
  `components/waves/specs/saveWaveSettingsOnChain.ts`,
  `components/waves/groups/WaveChainSettingsNote.tsx`,
  `components/waves/header/name/WaveHeaderNameEditModal.tsx`).
- Untranslated surface: `waves.chainSettings.*` (the Access note, the saved,
  pending and failed toasts, and the refusals of a settings change, with the
  name length interpolated), and the notice's name for a settings change
  once a block took it (`chainIdentity.waves.inBlock.write.settings`).
- Current fallback: these keys exist only in `en-US`; the partial locale
  catalogs fall back to the reviewed `en-US` messages.
- Still English in every locale: a few shared 6529 Network messages that
  this flow can show and that other waves writes show too, such as "This
  wave isn't on the 6529 Network." from the shared wave lookup
  (`lib/chain-waves/ids.ts`). Gateway, fee and draft errors already come
  from the `chain-identity` messages, and so does the wallet signature
  refusal (`BAD_WALLET_SIGNATURE`, raised in
  `lib/chain-identity/operation.ts`, worded by
  `chainIdentity.error.BAD_WALLET_SIGNATURE`); those messages exist only in
  `en-US` too.
- User impact: users in other locales see English settings toasts and
  refusals in a moved wave.
- Owner/follow-up: frontend Wave UI localization follow-up.
- Remediation: add reviewed entries to the partial locale catalogs, and move
  the shared wave lookup's messages to keys at the UI boundary.
