import { act, render, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import {
  LexicalComposer,
  type InitialConfigType,
} from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import LexicalErrorBoundary from "@lexical/react/LexicalErrorBoundary";
import { $createCodeNode, CodeNode } from "@lexical/code";
import { $createLinkNode, LinkNode } from "@lexical/link";
import { $convertToMarkdownString } from "@lexical/markdown";
import { EMOJI_TRANSFORMER } from "@/components/drops/create/lexical/transformers/EmojiTransformer";
import { $dfs } from "@lexical/utils";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isTextNode,
  type LexicalEditor,
  type LexicalNode,
} from "lexical";
import EmojiPlugin from "@/components/drops/create/lexical/plugins/emoji/EmojiPlugin";
import { EmojiNode } from "@/components/drops/create/lexical/nodes/EmojiNode";

jest.unmock("lexical");

// The emoji data, loaded, with one emoji the editor knows: :smile:.
jest.mock("@/contexts/EmojiContext", () => {
  const smile = {
    id: "smile",
    name: "Smiling face",
    keywords: "smile",
    skins: [{ native: "\u{1F604}" }],
  };
  const value = {
    emojiMap: [],
    findCustomEmoji: () => null,
    findNativeEmoji: (id: string) =>
      id.replaceAll(":", "") === "smile" ? smile : null,
    loadEmojiData: async () => undefined,
  };
  return { useEmoji: () => value };
});

// What the editor shows for :smile:.
const SMILE = "\u{1F604}";

const seen: { editor: LexicalEditor | null } = { editor: null };

function EditorWatch() {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => {
    seen.editor = editor;
    return () => {
      seen.editor = null;
    };
  }, [editor]);
  return null;
}

// An editor that starts with one block, and runs the emoji plugin.
const startingWith = (block: () => LexicalNode): InitialConfigType => ({
  namespace: "emoji-plugin-test",
  nodes: [EmojiNode, CodeNode, LinkNode],
  onError: (error) => {
    throw error;
  },
  editorState: () => {
    $getRoot().append(block());
  },
});

// The plugin goes through the words once it mounts, in an effect that
// render has run; its update commits once pending work is flushed.
const renderEditor = async (
  block: () => LexicalNode,
  preserveSpacing = false
) => {
  render(
    <LexicalComposer initialConfig={startingWith(block)}>
      <RichTextPlugin
        contentEditable={<ContentEditable ariaLabel="Words" />}
        placeholder={null}
        ErrorBoundary={LexicalErrorBoundary}
      />
      <EmojiPlugin preserveSpacing={preserveSpacing} />
      <EditorWatch />
    </LexicalComposer>
  );
  await act(async () => {});
};

// The words of each block, the words in inline code, and how many emoji
// the editor holds.
const editorNow = () => {
  const editor = seen.editor;
  if (!editor) throw new Error("Expected the editor");
  return editor.getEditorState().read(() => {
    const blocks = $getRoot().getChildren();
    const nodes = $dfs().map(({ node }) => node);
    return {
      blocks: blocks.map((block) => block.getTextContent()),
      code: nodes
        .filter($isTextNode)
        .filter((node) => node.hasFormat("code"))
        .map((node) => node.getTextContent()),
      emoji: nodes.filter((node) => node.getType() === "emoji").length,
    };
  });
};

describe("emoji codes the plugin leaves as typed", () => {
  it("round-trips inline edits without adding spaces or changing link and code text", async () => {
    await renderEditor(
      () =>
        $createParagraphNode().append(
          $createTextNode("Hi :smile: there:smile:! "),
          $createTextNode(":smile:").toggleFormat("code"),
          $createLinkNode("https://example.com").append(
            $createTextNode(":smile:")
          )
        ),
      true
    );
    expect(editorNow()).toEqual({
      blocks: ["Hi  there! :smile::smile:"],
      code: [":smile:"],
      emoji: 2,
    });
    expect(
      seen.editor
        ?.getEditorState()
        .read(() => $convertToMarkdownString([EMOJI_TRANSFORMER]))
    ).toContain("Hi :smile: there:smile:!");
  });

  it("turns a code in plain words into its emoji", async () => {
    await renderEditor(() =>
      $createParagraphNode().append($createTextNode("Plain :smile:"))
    );
    expect(await screen.findByText(SMILE)).toBeInTheDocument();
    // The emoji takes the code's place, with a space after it.
    expect(editorNow()).toEqual({ blocks: ["Plain  "], code: [], emoji: 1 });
  });

  it("keeps a code in a code block as typed", async () => {
    await renderEditor(() =>
      $createCodeNode().append($createTextNode(":smile:"))
    );
    expect(editorNow()).toEqual({ blocks: [":smile:"], code: [], emoji: 0 });
  });

  it("keeps a code in inline code as typed, still as code", async () => {
    await renderEditor(() =>
      $createParagraphNode().append(
        $createTextNode("Use "),
        $createTextNode(":smile:").toggleFormat("code"),
        $createTextNode(" here")
      )
    );
    expect(editorNow()).toEqual({
      blocks: ["Use :smile: here"],
      code: [":smile:"],
      emoji: 0,
    });
  });

  it("keeps a code in a link's text as typed", async () => {
    await renderEditor(() =>
      $createParagraphNode().append(
        $createLinkNode("https://example.com").append(
          $createTextNode("see :smile:")
        )
      )
    );
    expect(editorNow()).toEqual({
      blocks: ["see :smile:"],
      code: [],
      emoji: 0,
    });
  });
});
