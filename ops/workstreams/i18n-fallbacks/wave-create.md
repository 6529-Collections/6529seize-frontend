# English fallbacks for Network Wave creation

Create Wave and New subwave share messages on the web and in 6529 Desktop.
For `en-GB`, `fr-FR`, `es-ES` and `de-DE`, missing translations fall back to
English. Several error messages come directly from the writer and bypass
the translation catalog.

- The form uses the `chainIdentity.waves.create` messages from `en-US`
  where the selected locale has no translation.
- `lib/chain-waves/waveCreateDocument.ts` returns English explanations for
  problems with the wave name, description or size.
- `lib/chain-waves/waveCreateWriters.ts` returns English explanations for
  parent wave and group checks, incompatible Desktop versions and the
  outcome of an earlier request. Access refusals include a role name and
  guidance on choosing another saved group or confirming parent visibility.
- `lib/chain-waves/groupDefinition.ts` explains in English why a saved list
  cannot establish current NFT ownership. The warning asks the creator
  to keep the holder rule in place.
- `components/chain-waves/chainWavesErrorMessage.ts` supplies English next
  steps for network errors in `BY_WRITE.waveCreate`.

Moving these errors into the catalog requires the writer to identify
the reason for each refusal. The form can then select a translated
sentence for the notification. Retry guidance depends on whether a request
failed before signing, a signed request is waiting for a block, or the
site is waiting to list the Wave.
