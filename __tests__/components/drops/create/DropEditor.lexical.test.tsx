import { createRef, type RefObject } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  $getRoot,
  $getSelection,
  $isRangeSelection,
  type LexicalEditor,
} from "lexical";
import DropEditor, {
  type DropEditorHandles,
} from "@/components/drops/create/DropEditor";
import { CreateDropDraftContext } from "@/components/drops/create/CreateDropDraftContext";
import { CreateDropType } from "@/components/drops/create/types";
import { CreateDropScreenType } from "@/components/drops/create/utils/CreateDropWrapper";
import { editorStartOf } from "@/components/competitions/CompetitionEntryEdit";
import type { CreateDropConfig } from "@/entities/IDrop";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import {
  editorStartWordsOf,
  withUntouchedWords,
} from "@/lib/chain-waves/entryEdit";

jest.unmock("lexical");

const originalRangeRect = Object.getOwnPropertyDescriptor(
  Range.prototype,
  "getBoundingClientRect"
);
beforeAll(() => {
  // jsdom has no range layout; Lexical reads this when scrolling the caret.
  Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => new DOMRect(),
  });
});
afterAll(() => {
  if (originalRangeRect) {
    Object.defineProperty(
      Range.prototype,
      "getBoundingClientRect",
      originalRangeRect
    );
  } else {
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
  }
});

// The editor, its wrapper and every editor plugin are real. Only outside
// data, the wallet and the emoji picker's panel are stubbed.
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    isSafeWallet: false,
    address: "0x0000000000000000000000000000000000000001",
    hasValidWalletAuth: true,
  }),
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false }),
}));
jest.mock("@/hooks/useIdentitiesSearch", () => ({
  IDENTITY_SEARCH_MIN_HANDLE_LENGTH: 3,
  useIdentitiesSearch: () => ({ identities: [] }),
}));
jest.mock("@/hooks/useMentionAliases", () => ({
  useMentionAliases: () => ({ aliases: [], enabled: false, isFetched: true }),
}));
jest.mock("@/hooks/useWavesSearch", () => ({
  useWavesSearch: () => ({ waves: [] }),
}));
jest.mock("@/hooks/useAlchemyNftQueries", () => ({
  useTokenMetadataQuery: () => ({ data: [] }),
}));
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

let mockEditor: LexicalEditor | null = null;
jest.mock("@/components/waves/CreateDropEmojiPicker", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { useLexicalComposerContext } = jest.requireActual<
    typeof import("@lexical/react/LexicalComposerContext")
  >("@lexical/react/LexicalComposerContext");
  return function CaptureEditor() {
    const [editor] = useLexicalComposerContext();
    React.useEffect(() => {
      mockEditor = editor;
      return () => {
        mockEditor = null;
      };
    }, [editor]);
    return null;
  };
});

// What the editor shows for :smile:.
const SMILE = "\u{1F604}";

// An entry of one part with these words, as the form gets it to edit.
const entryWith = (content: string): ApiDrop =>
  ({
    id: "0xentry",
    title: "The entry",
    parts: [
      {
        part_id: 1,
        content,
        media: [],
        attachments: [],
        quoted_drop: null,
      },
    ],
    referenced_nfts: [],
    mentioned_users: [],
    mentioned_waves: [],
    metadata: [],
  }) as never;

type Reported = jest.Mock<void, [CreateDropConfig]>;

// The editor as the form renders it: an edit starts from the entry in the
// draft context, a new entry from nothing.
const renderEditor = (entry: ApiDrop | null) => {
  const editor = createRef<DropEditorHandles>();
  const onReady: Reported = jest.fn<void, [CreateDropConfig]>();
  const dropEditor = (
    <DropEditor
      ref={editor}
      profile={{ id: "author", handle: "author" } as never}
      quotedDrop={null}
      type={CreateDropType.DROP}
      loading={false}
      dropEditorRefreshKey={1}
      showSubmit={false}
      submitOnEnter={false}
      wave={null}
      waveId={null}
      forceScreenType={CreateDropScreenType.DESKTOP}
      mediaUploadPurpose={ApiMediaUploadPurpose.DecisionEntry}
      onSubmitDrop={() => undefined}
    />
  );
  render(
    entry ? (
      <CreateDropDraftContext.Provider
        value={{
          initialDrop: editorStartOf(entry, []),
          onChange: () => undefined,
          onReady,
          label: "Words",
          errorId: "words-error",
          invalid: false,
          autoFocus: false,
        }}
      >
        {dropEditor}
      </CreateDropDraftContext.Provider>
    ) : (
      dropEditor
    )
  );
  return { editor, onReady };
};

// The words of each part as the editor writes them at Save.
const wordsAtSave = (editor: RefObject<DropEditorHandles | null>) =>
  editor.current?.getDropSnapshot()?.parts.map((part) => part.content) ?? null;

// The words an edit sends at Save: the editor's, or the entry's own in a
// part whose words read as they did when the editor reported its start.
const wordsSent = (
  editor: RefObject<DropEditorHandles | null>,
  entry: ApiDrop,
  onReady: Reported
) => {
  const snapshot = editor.current?.getDropSnapshot();
  if (!snapshot) throw new Error("Expected the editor");
  const now = snapshot.parts.map((part) => part.content ?? "");
  const shown = onReady.mock.calls[0]?.[0];
  const start = shown ? editorStartWordsOf(shown.parts, entry) : null;
  const request = {
    parts: snapshot.parts.map((part) => ({
      content: part.content,
      quoted_drop: null,
      media: [],
    })),
  } as never;
  return withUntouchedWords(request, entry, start, now).parts.map(
    (part) => part.content
  );
};

// Text typed at the end of the editor's words.
const typeAtEnd = async (text: string) => {
  await waitFor(() => expect(mockEditor).not.toBeNull());
  const editor = mockEditor;
  if (!editor) throw new Error("Expected the real editor");
  await act(async () => {
    editor.update(
      () => {
        $getRoot().selectEnd();
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) {
          throw new Error("Expected a caret");
        }
        selection.insertText(text);
      },
      { discrete: true }
    );
  });
};

describe("emoji codes in the drop editor", () => {
  it("sends an untouched part with an emoji code byte for byte, as an edit of the title alone does", async () => {
    const words = "Hello :smile: world";
    const entry = entryWith(words);
    const { editor, onReady } = renderEditor(entry);
    // The author sees the emoji, not its code.
    expect(await screen.findByText(SMILE)).toBeInTheDocument();
    await waitFor(() => expect(wordsAtSave(editor)).toEqual([words]));
    expect(wordsSent(editor, entry, onReady)).toEqual([words]);
  });

  it("keeps a part that holds only an emoji code, byte for byte", async () => {
    const entry = entryWith(":smile:");
    const { editor, onReady } = renderEditor(entry);
    expect(await screen.findByText(SMILE)).toBeInTheDocument();
    await waitFor(() => expect(wordsAtSave(editor)).toEqual([":smile:"]));
    expect(wordsSent(editor, entry, onReady)).toEqual([":smile:"]);
  });

  it("sends an untouched part's own bytes when the editor writes its words differently", async () => {
    // The editor drops the two spaces that end the first line and writes
    // the lines as two paragraphs, so its words differ from the entry's.
    const words = "A line  \nnext :smile:";
    const entry = entryWith(words);
    const { editor, onReady } = renderEditor(entry);
    expect(await screen.findByText(SMILE)).toBeInTheDocument();
    await waitFor(() =>
      expect(wordsAtSave(editor)).toEqual(["A line\n\nnext :smile:"])
    );
    // The start the editor reported reads the same, so the part is
    // untouched and goes out as the entry has it.
    expect(wordsSent(editor, entry, onReady)).toEqual([words]);
  });

  it("keeps an emoji code in words the author adds to", async () => {
    const { editor } = renderEditor(entryWith("Hello :smile: world"));
    expect(await screen.findByText(SMILE)).toBeInTheDocument();
    await typeAtEnd(" and more");
    await waitFor(() =>
      expect(wordsAtSave(editor)).toEqual(["Hello :smile: world and more"])
    );
  });

  it("keeps an emoji code typed into a new entry", async () => {
    const { editor } = renderEditor(null);
    await typeAtEnd("Hi :smile:");
    // The emoji takes the code's place, with a space after it.
    expect(await screen.findByText(SMILE)).toBeInTheDocument();
    await waitFor(() => expect(wordsAtSave(editor)).toEqual(["Hi :smile: "]));
  });
});

describe("the editor's start report", () => {
  it("comes once from the form's compact view, with the entry's words", async () => {
    const { onReady } = renderEditor(entryWith("The entry's words"));
    // The view the form shows first: the compact one.
    expect(await screen.findByRole("textbox", { name: "Words" })).toHaveClass(
      "editor-input-one-liner"
    );
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    const shown = onReady.mock.calls[0]?.[0];
    expect(shown?.parts.map((part) => part.content)).toEqual([
      "The entry's words",
    ]);
    // Typing renders the editor again, and nothing reports again.
    await typeAtEnd(" and more");
    await act(async () => {});
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
