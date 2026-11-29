# On-chain Museum preview: i18n fallback debt

Kept here as the workstream tracker entry that
`ops/standards/frontend-i18n-localization.md` asks for.

| Route | Untranslated surface | Current fallback | Remediation |
| --- | --- | --- | --- |
| `/museum/network-onchain`, `/museum/network-onchain/texts`, `/museum/network-onchain/records/[subjectId]` | All of the preview's own copy, in `i18n/messages/museumOnchain.en-US.json` (labels, checks, captions, empty and failure states) | `en-US` for every locale | Translate the `museumOnchain` namespace once the preview leaves test status. Record values (titles, texts, credit lines) stay as the Museum published them and are not translated. |

The pages render every date and number through `i18n/format.ts`. The ISO timestamps and accession
numbers they sort by compare by code point, because they are identifiers, not words.
