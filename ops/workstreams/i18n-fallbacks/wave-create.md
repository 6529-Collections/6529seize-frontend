# Creating a wave or subwave on the 6529 Network

The Create Wave and New subwave forms share these messages on the web and
in 6529 Desktop. People using `en-GB`, `fr-FR`, `es-ES` or `de-DE` can see
English instructions, including advice about whether they can try again.

- The form uses the `chainIdentity.waves.create` messages from `en-US`
  where the selected locale has no translation.
- `lib/chain-waves/waveCreateDocument.ts` returns English explanations for
  problems with the wave name, description or size.
- `lib/chain-waves/waveCreateWriters.ts` returns English explanations for
  parent wave and group checks, incompatible Desktop versions and the
  outcome of an earlier request.
- `components/chain-waves/chainWavesErrorMessage.ts` supplies English next
  steps for network errors in `BY_WRITE.waveCreate`.

The frontend Waves localization team should move the remaining messages
into the catalog and review the form and error messages together. Preserve
the distinction between a request that failed before signing, one still
waiting for a block and a wave waiting to appear on 6529.io.
