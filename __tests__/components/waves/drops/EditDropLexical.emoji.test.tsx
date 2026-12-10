import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { $getRoot, type LexicalEditor } from "lexical";
import EditDropLexical from "@/components/waves/drops/EditDropLexical";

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

jest.mock("@/components/waves/CreateDropEmojiPicker", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: false, isMobileDevice: false }),
}));

// The editor, as a plugin inside it sees it.
const mockEditor: { current: LexicalEditor | null } = { current: null };

// The mentions plugin stands in here: it passes the editor on and holds
// no mention.
jest.mock(
  "@/components/drops/create/lexical/plugins/mentions/MentionsPlugin",
  () => {
    const { forwardRef, useLayoutEffect } = jest.requireActual("react");
    const { useLexicalComposerContext } = jest.requireActual(
      "@lexical/react/LexicalComposerContext"
    );
    return {
      __esModule: true,
      default: forwardRef((_props: unknown, _ref: unknown) => {
        const [editor] = useLexicalComposerContext();
        useLayoutEffect(() => {
          mockEditor.current = editor;
          return () => {
            mockEditor.current = null;
          };
        }, [editor]);
        return null;
      }),
    };
  }
);

jest.mock(
  "@/components/drops/create/lexical/plugins/waves/WaveMentionsPlugin",
  () => {
    const { forwardRef } = jest.requireActual("react");
    return {
      __esModule: true,
      default: forwardRef((_props: unknown, _ref: unknown) => null),
    };
  }
);

jest.mock(
  "@/components/drops/create/lexical/plugins/PlainTextPastePlugin",
  () => ({
    __esModule: true,
    default: () => null,
  })
);

// What the editor shows for :smile:.
const SMILE = "\u{1F604}";

const editorProps = {
  initialMentions: [],
  initialGroupMentions: [],
  initialWaveMentions: [],
  canMentionAll: false,
  waveId: "wave",
  isSaving: false,
};

// Adds words at the end of the drop, as typing them would.
const appendWords = async (words: string) => {
  const editor = mockEditor.current;
  if (!editor) throw new Error("Expected the editor");
  await act(async () => {
    editor.update(
      () => {
        $getRoot().selectEnd().insertText(words);
      },
      { discrete: true }
    );
  });
};

describe("editing a drop with an emoji code", () => {
  it("keeps an emoji code when other words of the drop change", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    render(
      <EditDropLexical
        {...editorProps}
        initialContent="hello :smile: world"
        onSave={onSave}
        onCancel={onCancel}
      />
    );
    // The drop has loaded: its emoji shows.
    expect(await screen.findByText(SMILE)).toBeInTheDocument();

    await appendWords(" again");
    await user.click(screen.getByRole("button", { name: "save" }));

    expect(onSave).toHaveBeenCalledWith(
      "hello :smile: world again",
      [],
      [],
      []
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it.each([
    ["with an emoji code", "hello :smile: world", SMILE],
    [
      "with an emoji code in a link's text",
      "[see :smile:](https://example.com)",
      "see :smile:",
    ],
    ["with an emoji code in inline code", "use `:smile:` here", ":smile:"],
  ])(
    "does not save a drop %s when nothing changed",
    async (_label, words, shown) => {
      const user = userEvent.setup();
      const onSave = jest.fn();
      const onCancel = jest.fn();
      render(
        <EditDropLexical
          {...editorProps}
          initialContent={words}
          onSave={onSave}
          onCancel={onCancel}
        />
      );
      // The drop has loaded: the emoji, or the code as typed, shows.
      expect(await screen.findByText(shown)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "save" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(onCancel).toHaveBeenCalledTimes(1);
    }
  );

  it("keeps an emoji code in drop text that arrives after the editor opens", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    const { rerender } = render(
      <EditDropLexical
        {...editorProps}
        initialContent=""
        onSave={onSave}
        onCancel={onCancel}
      />
    );
    rerender(
      <EditDropLexical
        {...editorProps}
        initialContent="hello :smile: world"
        onSave={onSave}
        onCancel={onCancel}
      />
    );
    // The drop has loaded: its emoji shows.
    expect(await screen.findByText(SMILE)).toBeInTheDocument();

    await appendWords(" again");
    await user.click(screen.getByRole("button", { name: "save" }));

    expect(onSave).toHaveBeenCalledWith(
      "hello :smile: world again",
      [],
      [],
      []
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });
});
