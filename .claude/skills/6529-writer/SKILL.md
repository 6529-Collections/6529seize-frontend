---
name: 6529-writer
description: Write or edit any text in a 6529 repository (docs, READMEs, comments, error messages, commit messages, PR descriptions, interface strings, Wave posts, Museum labels and essays) to the shared 6529 writing guide, and check it before handing over. Use whenever a task adds or changes prose.
---

# 6529 Writer

6529 Writer holds the writing guide, the checker and the language judge that 6529 repositories
share, and its guide applies to every text in this repository. Its checker finds the faults a regular expression can find, and its language judge, a
language model, grades the rest. An untrue statement fails a text outright.

## Before you write

1. Find the voice of the file you are writing, the set of rules for its kind of text. Read
   `.6529-writer.json` at the repository root: `voices` maps path patterns to voices, `json` maps
   the string fields of JSON files to voices, and `default_voice` covers the rest (technical when
   unset).
2. Load the rules for that voice, one of developer, solidity, technical, interface, editorial and
   curatorial:

   ```bash
   6529-writer guide --voice <voice>
   ```

3. If the command is missing, install the release the repository pins, then run step 2 again. The
   install needs Python 3.10 or later, git and pip.
   1. Find the tag. In a workflow under `.github/workflows/`, it follows the `@` in the `uses:`
      line that names `6529-Collections/6529-writer`, such as `v0.10.0`. A repository that runs
      only the pre-commit hooks gives it as `rev:` in `.pre-commit-config.yaml`. A repository that
      pins no release can use the tag of the latest release on the
      [releases page](https://github.com/6529-Collections/6529-writer/releases).
   2. Install that release:

      ```bash
      pip install "git+https://github.com/6529-Collections/6529-writer@<tag>"
      ```

## While you write

- Say only what is true, and check each fact against its record: the code, the chain, the accession
  file, the vote, the media. Never invent a fact to make a sentence specific. Write `[fact: what is
  missing]` in its place and name each one in your hand-over: the text is not ready to publish until
  a person fills it.
- Run every command you write down. Give numbers with the conditions they came from.
- Open on a fact about the subject. No em dashes, no exclamation marks, no emoji.

## Before you hand over

Check the lines you changed:

```bash
6529-writer check --diff origin/main
```

`--diff` reports the hits that touch a line changed since the merge base with `origin/main`. A hit
on a whole paragraph counts when one of its lines changed. A deletion counts as a change to the
lines on either side of it, so a hit can fall on a sentence you did not edit. Put the pull request's
base branch in place of `main`, or the repository's default branch when there is no pull request
yet. Each hit is a line such as `README.md:3: banned (strict): robust`, and only a strict rule's hit
carries `(strict)`. Fix every strict hit: while one stands, the check exits 1, and in CI it fails
the pull request. Read each flagged hit, and fix it or keep it for a reason you can state. Opt out
of a strict rule only when the rule is wrong for that line, with a comment such as
`<!-- writing: allow <rule>: <reason> -->`. A run with no hits ends on `0 hits in 0 of N files`,
where N is the number of files it checked.

The check reads the Markdown files and the JSON string fields that the config selects. A code
comment, or any other changed text outside them, goes unchecked: name it in your hand-over so that
a person reads it.

Report the check's output in your hand-over. Do not claim the text passes the language judge: only
the judge grades it, from the prompt that `6529-writer judge prompt` builds, sent to a model that
`6529-writer judge score` has checked.
