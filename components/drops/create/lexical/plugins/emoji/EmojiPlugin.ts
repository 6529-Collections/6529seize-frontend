"use client";

import {
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { LexicalEditor } from "lexical";
import {
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $createRangeSelection,
  $setSelection,
  TextNode,
} from "lexical";
import { EmojiNode } from "@/components/drops/create/lexical/nodes/EmojiNode";
import { useEmoji } from "@/contexts/EmojiContext";

import { ComposerEmojiContext } from "@/components/composer/ComposerEmojiContext";

const EMOJI_TEST_REGEX = /:(\w+)/;
export const EMOJI_MATCH_REGEX = /:(\w+):/g;
const PRIVATE_EMOJI_MATCH_REGEX = /:([A-Za-z0-9_+-]{1,62}):/gu;
/**
 * Same pattern, without `g`, for `@lexical/markdown` text-match transformers:
 * they match with `String.prototype.match` and read `match.index`, which is
 * `undefined` for a global regex — the text node then splits at the wrong offset
 * and only a token at position 0 converts. Keep the two patterns in step.
 */
// Spelled out rather than derived from EMOJI_MATCH_REGEX.source: the repo's
// security/detect-non-literal-regexp rule rejects a computed RegExp, and
// suppressing it is not worth it here. A test asserts the two sources stay
// identical, so they cannot drift apart unnoticed.
export const EMOJI_SINGLE_MATCH_REGEX = /:(\w+):/;

type EmojiMatch = {
  readonly matchText: string;
  readonly emojiId: string;
  readonly startIndex: number;
  readonly endIndex: number;
};

type SelectionSnapshot = {
  readonly anchorNodeKey: string | null;
  readonly anchorOffset: number;
};

type ReplacementNodes = {
  readonly nodes: (TextNode | EmojiNode)[];
  readonly cursorNode: TextNode | null;
};

const getSelectionSnapshot = (): SelectionSnapshot => {
  const selection = $getSelection();

  if (!$isRangeSelection(selection)) {
    return { anchorNodeKey: null, anchorOffset: 0 };
  }

  const anchorNode = selection.anchor.getNode();
  return {
    anchorNodeKey: anchorNode.getKey(),
    anchorOffset: selection.anchor.offset,
  };
};

const getEmojiMatches = (
  textContent: string,
  pattern = EMOJI_MATCH_REGEX
): EmojiMatch[] =>
  Array.from(textContent.matchAll(pattern), (match) => ({
    matchText: match[0],
    emojiId: match[1] ?? "",
    startIndex: match.index,
    endIndex: match.index + match[0].length,
  }));

const shouldPlaceCursorAfterEmoji = ({
  match,
  node,
  selection,
}: {
  readonly match: EmojiMatch;
  readonly node: TextNode;
  readonly selection: SelectionSnapshot;
}): boolean =>
  selection.anchorNodeKey === node.getKey() &&
  selection.anchorOffset >= match.startIndex &&
  selection.anchorOffset <= match.endIndex;

const appendTrailingText = ({
  lastIndex,
  nodes,
  textContent,
}: {
  readonly lastIndex: number;
  readonly nodes: (TextNode | EmojiNode)[];
  readonly textContent: string;
}) => {
  if (lastIndex >= textContent.length) {
    return;
  }

  const afterText = textContent.slice(lastIndex);
  const lastCreated = nodes.at(-1);
  if (lastCreated instanceof TextNode) {
    lastCreated.setTextContent(lastCreated.getTextContent() + afterText);
    return;
  }

  nodes.push(new TextNode(afterText));
};

const createReplacementNodes = ({
  isEmojiIdValid,
  matches,
  node,
  selection,
  textContent,
}: {
  readonly isEmojiIdValid: (emojiId: string) => boolean;
  readonly matches: EmojiMatch[];
  readonly node: TextNode;
  readonly selection: SelectionSnapshot;
  readonly textContent: string;
}): ReplacementNodes | null => {
  let lastIndex = 0;
  const nodes: (TextNode | EmojiNode)[] = [];
  let cursorNode: TextNode | null = null;

  for (const match of matches) {
    if (match.startIndex > lastIndex) {
      const beforeText = textContent.slice(lastIndex, match.startIndex);
      if (beforeText.length > 0) {
        nodes.push(new TextNode(beforeText));
      }
    }

    if (!isEmojiIdValid(match.emojiId)) {
      nodes.push(new TextNode(match.matchText));
      return null;
    }

    nodes.push(new EmojiNode(match.emojiId));

    const trailingTextNode = new TextNode(" ");
    nodes.push(trailingTextNode);

    if (shouldPlaceCursorAfterEmoji({ match, node, selection })) {
      cursorNode = trailingTextNode;
    }

    lastIndex = match.endIndex;
  }

  appendTrailingText({ lastIndex, nodes, textContent });

  return { nodes, cursorNode };
};

const replaceTextNode = (
  node: TextNode,
  replacementNodes: readonly (TextNode | EmojiNode)[]
) => {
  let previousNode: TextNode | EmojiNode = node;
  for (const replacementNode of replacementNodes) {
    previousNode.insertAfter(replacementNode);
    previousNode = replacementNode;
  }

  node.remove();
};

const restoreCursor = (cursorNode: TextNode | null) => {
  if (cursorNode === null) {
    return;
  }

  const cursorTextNodeKey = cursorNode.getKey();
  const newSelection = $createRangeSelection();
  newSelection.anchor.set(cursorTextNodeKey, 0, "text");
  newSelection.focus.set(cursorTextNodeKey, 0, "text");
  $setSelection(newSelection);
};

// Elements whose text keeps a code as typed: a code block, and a link,
// whose markdown writes only its text, so an emoji in it would be lost.
// Matched by node type, so this module loads without the code and link
// packages.
const KEEPS_CODES_AS_TYPED = new Set(["code", "link", "autolink"]);

/**
 * Whether a code in this text stays as typed rather than becoming an
 * emoji: in inline code, a code block or a link's text. The editor shows
 * it as written, and its markdown keeps it.
 */
const $keepsCodesAsTyped = (node: TextNode): boolean => {
  if (node.hasFormat("code")) {
    return true;
  }
  for (
    let parent = node.getParent();
    parent !== null;
    parent = parent.getParent()
  ) {
    if (KEEPS_CODES_AS_TYPED.has(parent.getType())) {
      return true;
    }
  }
  return false;
};

function transformEmojiTextToNode(
  editor: LexicalEditor,
  isEmojiIdValid: (emojiId: string) => boolean
) {
  editor.update(() => {
    const selection = getSelectionSnapshot();

    for (const node of $getRoot().getAllTextNodes()) {
      const textContent = node.getTextContent();
      if (!EMOJI_TEST_REGEX.test(textContent) || $keepsCodesAsTyped(node)) {
        continue;
      }

      const matches = getEmojiMatches(textContent);
      if (!matches.some(({ emojiId }) => isEmojiIdValid(emojiId))) {
        return;
      }

      const replacement = createReplacementNodes({
        isEmojiIdValid,
        matches,
        node,
        selection,
        textContent,
      });
      if (replacement === null) {
        return;
      }

      replaceTextNode(node, replacement.nodes);
      restoreCursor(replacement.cursorNode);
    }
  });
}

const PublicEmojiPlugin = ({
  preserveSpacing,
  disabled = false,
}: {
  readonly disabled?: boolean | undefined;
  readonly preserveSpacing?: boolean;
}) => {
  const [editor] = useLexicalComposerContext();
  const { emojiMap, findNativeEmoji, loadEmojiData } = useEmoji();

  const customEmojiIds = useMemo(() => {
    const ids = new Set<string>();
    emojiMap.forEach((category) => {
      category.emojis.forEach((emoji) => {
        ids.add(emoji.id);
      });
    });
    return ids;
  }, [emojiMap]);

  const isEmojiIdValid = useCallback(
    (emojiId: string) => {
      if (customEmojiIds.has(emojiId)) {
        return true;
      }

      return Boolean(findNativeEmoji(emojiId));
    },
    [customEmojiIds, findNativeEmoji]
  );

  useEffect(() => {
    if (disabled) {
      return;
    }

    void loadEmojiData();

    // Editing existing text must not add a space for every shortcode on load.
    if (preserveSpacing) {
      return registerEmojiTokens(editor, isEmojiIdValid, "public");
    }
    transformEmojiTextToNode(editor, isEmojiIdValid);

    return editor.registerTextContentListener((textContent) => {
      if (EMOJI_TEST_REGEX.test(textContent)) {
        transformEmojiTextToNode(editor, isEmojiIdValid);
      }
    });
  }, [disabled, editor, isEmojiIdValid, loadEmojiData, preserveSpacing]);

  return null;
};

function PrivateEmojiPlugin({
  isValid,
  disabled,
}: {
  readonly isValid: (id: string) => boolean;
  readonly disabled: boolean;
}) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    if (disabled) return;
    return registerEmojiTokens(editor, isValid, "private");
  }, [disabled, editor, isValid]);
  return null;
}

function registerEmojiTokens(
  editor: LexicalEditor,
  isValid: (id: string) => boolean,
  catalog: "public" | "private"
) {
  const pattern =
    catalog === "public" ? EMOJI_MATCH_REGEX : PRIVATE_EMOJI_MATCH_REGEX;
  const unregister = editor.registerNodeTransform(TextNode, (node) => {
    if (
      catalog === "public" &&
      (!node.isSimpleText() || $keepsCodesAsTyped(node))
    )
      return;
    const match = getEmojiMatches(node.getTextContent(), pattern).find(
      ({ emojiId }) => isValid(emojiId)
    );
    if (!match) return;
    const parts = node.splitText(match.startIndex, match.endIndex);
    const token = parts[match.startIndex === 0 ? 0 : 1];
    token?.replace(new EmojiNode(match.emojiId));
  });
  // A catalog can finish loading after the user has started typing.
  editor.update(() => {
    for (const node of $getRoot().getAllTextNodes()) node.markDirty();
  });
  return unregister;
}

export default function EmojiPlugin({
  preserveSpacing = false,
  disabled = false,
}: {
  readonly disabled?: boolean | undefined;
  readonly preserveSpacing?: boolean;
}) {
  const custom = useContext(ComposerEmojiContext);
  return custom
    ? createElement(PrivateEmojiPlugin, { disabled, isValid: custom.isValid })
    : createElement(PublicEmojiPlugin, { disabled, preserveSpacing });
}
