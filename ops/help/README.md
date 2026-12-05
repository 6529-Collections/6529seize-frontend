# 6529 Help Bot Corpus

`ops/help/help-index.json` is the frontend-owned source of truth for the
`@help6529` runtime knowledge corpus. The backend bot runtime consumes the
published copy at `/help-index.json`; it should not hardcode frontend product
knowledge.

The published `/help-index.json` artifact must stay publicly readable, including
on staging, so the backend help bot can fetch the environment-matching corpus.

When user-facing frontend behavior changes, update this corpus in the same PR if
users may reasonably ask `@help6529` about it. This includes routes, visible
controls, tabs, workflow steps, empty states, eligibility explanations, and
canonical links.

Each record should be short, factual, and linkable:

- `aliases` should include natural phrases users might type.
- `keywords` should include important retrieval terms.
- `facts` should be concise statements the bot can safely reuse.
- Desktop `brief_answer` contains the short default/fallback response (at most 900 characters); `answer_links` lists relevant named public destinations for the final footer. Detailed facts remain available on request.
- `canonical_path` should be the best 6529.io destination for the answer.
- `link_label` should be the page/action label used when the bot links to
  `canonical_path`; omit it only when the record `title` is already the best
  link text.
- `related_paths` should include only useful fallback or adjacent destinations.
- `source_refs` should point to the frontend docs, components, or route files
  that justify the record.
- `environments` may contain `local`, `staging`, and `production` for records
  whose routes or controls are available only in selected environments. Omit
  it for records that are valid everywhere.
- Do not index migrated legacy WordPress pages. The sync script rejects records
  whose canonical or related paths resolve to WordPress-migrated `page.tsx`
  files, or whose `source_refs` point at those files.

Run both sync steps after editing:

```bash
./bin/6529 run help-index:sync
./bin/6529 run agent-files:sync
```

`help-index:sync` validates record shape, required V1 records, source refs, and
internal route paths, then filters environment-scoped records using
`BASE_ENDPOINT` and writes `public/help-index.json`. Missing or unrecognized
endpoints fail closed to the production corpus. `agent-files:sync` regenerates
`public/glossary.json` and `public/llms.txt` from that published,
environment-matching corpus and `ops/help/llms.txt.template`.

Keep the template's mission summary, main site links, and agent integration
links aligned with the public site. Use the help index for detailed route
coverage. Do not present the corpus's manually maintained `generated_at` field
as the entry point's current revision or the freshness of live API data.

Commit the regenerated `public/` artifacts with the corpus change. PR CI runs
`__tests__/scripts/sync-agent-files.test.ts` (the "Verify agent files sync"
step) whenever these files change and fails if the committed artifacts drift
from the corpus.

## 6529 Desktop Classic (Core)

Desktop knowledge uses `desktop.*` records tagged `desktop-core`, with native
menu labels and pinned Core source references. See [Desktop corpus maintenance](desktop-core-sources.md)
and the [Desktop guides](../docs/desktop/README.md). Keep recovery effects and
local-data boundaries explicit; do not publish nonexistent website `/core` links.
