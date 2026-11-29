# On-chain Museum preview: i18n fallback debt

Kept here as the workstream tracker entry that
`ops/standards/frontend-i18n-localization.md` asks for.

| Route | Untranslated surface | Current fallback | Remediation |
| --- | --- | --- | --- |
| `/museum/network-onchain`, `/museum/network-onchain/texts`, `/museum/network-onchain/records/[subjectId]` | All of the preview's own copy, in `i18n/messages/museumOnchain.en-US.json` (labels, checks, captions, empty and failure states) | `en-US` for every locale | Translate the `museumOnchain` namespace once the preview leaves test status. Record values (titles, texts, credit lines) stay as the Museum published them and are not translated. |

The pages render dates and most numbers through `i18n/format.ts`. A few counts are still plain
`String()` interpolation, which reads the same in `en-US` but should move to `formatInteger`: list
counts in `FilterableGroups`, connection counts in the record page's headings, and
`DecisionStatement`'s range count. The ISO timestamps and accession numbers the pages sort by
compare by code point, because they are identifiers, not words.
