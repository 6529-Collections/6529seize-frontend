import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Slots always point into the caller's pinned US source. The dictionary never
// supplies HTML, paths, command text, or link destinations for restoration.
const reserved = /\{fixed[0-9]+\}/gu;
const args = /\{[A-Za-z]\w*\}/gu;
const fragments =
  /^\s+|\s+$|\x60[^\x60{}\n]*\x60|\x60chmod \+x |\x60|<\/?highlight>|[<>]|\]\([^\s()]+\)|\[|https?:\/\/(?:[\w.-]*[\w-]+(?:\/[\w-]+)?)?|(?:ar|ipfs):\/\/[A-Za-z]*|\*\*/gu;
const slot = (i) => "{fixed" + i + "}";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const matches = (s, re) => s.match(re) ?? [];
const spans = (s) =>
  [...s.matchAll(fragments)].map((m) => [m.index, m.index + m[0].length]);
export function protectMessage(s) {
  assert(!matches(s, reserved).length, "Reserved source token");
  const ranges = spans(s);
  if (!ranges.length) return { text: s };
  const parts = ranges.map(([a, b]) => s.slice(a, b));
  for (const part of parts)
    assert(!/[{}]/u.test(part), "Slot contains a variable");
  let index = 0;
  const text = s.replace(fragments, () => slot(index++));
  return { text, binding: { sha256: hash(s), ranges } };
}
function restore(source, text, binding) {
  const parts = binding.ranges.map(([a, b]) => source.slice(a, b));
  assert.deepEqual(
    matches(text, reserved),
    parts.map((_, i) => slot(i)),
    "Protected slot sequence"
  );
  assert.equal(spans(text).length, 0, "Unprotected markup or padding");
  assert.doesNotMatch(
    text,
    /(?:https?|javascript|data|file|vbscript|ar|ipfs):\/\/|javascript:|www\.|[\x00-\x09\x0b-\x1f\x7f-\x9f\u200b\u2028-\u202e\u2066-\u2069\ufeff\\\]]/iu
  );
  let i = 0;
  const full = text.replace(reserved, () => parts[i++]);
  assert.deepEqual(
    matches(full, fragments),
    parts,
    "Changed or merged protected fragments"
  );
  assert.deepEqual(
    matches(full, args).sort(),
    matches(source, args).sort(),
    "Runtime placeholders"
  );
  assert.doesNotMatch(full.replace(args, ""), /[{}]/u);
  assert.equal(full.split("\n").length, source.split("\n").length);
  assert.deepEqual(
    matches(full, /\x60[^\x60]*\x60/gu),
    matches(source, /\x60[^\x60]*\x60/gu),
    "Inline code changed"
  );
  for (const boundaries of [/^\s+/gu, /\s+$/gu]) {
    assert.deepEqual(
      matches(full, boundaries),
      matches(source, boundaries),
      "Padding changed"
    );
  }
  const markdown = (line) =>
    matches(line, /^(?:#+ |- |\d+\. )|(?:\*\*|\[|\]\([^)]+\)|\x60)/gu);
  const structure = (data) => data.split("\n").map(markdown);
  assert.deepEqual(structure(full), structure(source), "Markdown changed");
  return full;
}
export function restoreMessages(
  english,
  sitewideSource,
  localeMessages,
  context
) {
  const out = { ...localeMessages };
  const table = context.protectedParts ?? {};
  for (const [id, binding] of Object.entries(table)) {
    assert(
      Object.hasOwn(english, id) && Object.hasOwn(sitewideSource, id),
      "Missing source " + id
    );
    const s = english[id];
    const trusted = protectMessage(s);
    assert(
      trusted.binding && trusted.text === sitewideSource[id],
      "Source mismatch " + id
    );
    assert.deepEqual(binding, trusted.binding, "Wrong protected parts " + id);
    if (Object.hasOwn(out, id)) {
      try {
        out[id] = restore(s, out[id], trusted.binding);
      } catch (error) {
        throw new Error("Unsafe protected message " + id, { cause: error });
      }
    }
  }
  for (const [id, text] of Object.entries({ ...sitewideSource, ...out })) {
    assert(
      !matches(text, reserved).length || Object.hasOwn(table, id),
      "Unbound slot " + id
    );
    if (Object.hasOwn(out, id))
      assert(!matches(out[id], reserved).length, "Unrestored slot " + id);
  }
  return out;
}
