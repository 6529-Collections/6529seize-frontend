import type { TextMatchTransformer } from "@lexical/markdown";
import {
  $createMentionNode,
  $isMentionNode,
  MentionNode,
} from "../nodes/MentionNode";

/**
 * Only the bracketed format, to avoid conflicts — and deliberately NOT global.
 *
 * `@lexical/markdown` matches with `String.prototype.match` and then reads
 * `match.index` to split the text node. With a `g` flag `match` returns every
 * match and `index` is `undefined`, so the split falls back to offset 0 and
 * lands in the wrong place: any mention that is not at the very start of the
 * text was silently left as literal `@[handle]` text.
 *
 * Keep legacy word handles. Hyphens belong only to test handles and the
 * identity mirror's placeholders (wallet address or fallback profile UUID).
 */
export const MENTION_MATCH_REGEX =
  /@\[(?:\w+|t-\w{8,13}|id-0x[\da-f]{40}|id-[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\]/i;

export function createMentionTransformer(
  profileIdsByHandle?: ReadonlyMap<string, string>
): TextMatchTransformer {
  return {
    dependencies: [MentionNode],
    export: (node) => {
      if (!$isMentionNode(node)) {
        return null;
      }

      return `@[${node.getTextContent().substring(1)}]`;
    },
    regExp: MENTION_MATCH_REGEX,
    importRegExp: MENTION_MATCH_REGEX,
    replace: (textNode, [fullMatch]) => {
      if (!textNode.getTextContent().includes(fullMatch)) {
        return;
      }
      const handle = fullMatch.slice(2, -1);
      const profileId = profileIdsByHandle?.get(handle.toLowerCase()) ?? null;
      textNode.replace($createMentionNode(`@${handle}`, profileId));
    },
    trigger: "@",
    type: "text-match",
  };
}

export const MENTION_TRANSFORMER = createMentionTransformer();
