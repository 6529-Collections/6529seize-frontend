# Wave result count localization fallback debt

- Routes/components: the count of a decision's result under `/waves`: the
  decision admin's count (`components/competitions/ChainResultCount.tsx`),
  the disqualify dialog's count
  (`components/chain-waves/ChainDisqualifyCount.tsx`) and their hook
  (`components/competitions/useChainResultCount.ts`).
- Untranslated surface: `chainIdentity.waves.settle.*`: the count's lines,
  its dialog, fee, progress and wait line, "Trying again" while a read
  again is out, and the line that says a read again failed too. It also
  holds the 6529 Network's refusals of a count, and this site's own
  refusals and pending note. The decision admin's lines and the stage
  words the count shows are untranslated too.
- Current fallback: these keys exist only in `en-US`; the partial locale
  catalogs fall back to the reviewed `en-US` messages.
- User impact: users in `en-GB`, `fr-FR`, `es-ES` and `de-DE` see the count
  in English.
- Owner/follow-up: frontend Wave UI localization follow-up.
- Remediation: add reviewed entries for the whole count at once, so its
  dialog never shows two languages.
