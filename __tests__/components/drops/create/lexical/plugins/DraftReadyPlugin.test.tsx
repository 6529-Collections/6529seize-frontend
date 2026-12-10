import { act, render, waitFor } from "@testing-library/react";
import { useLayoutEffect } from "react";
import {
  LexicalComposer,
  type InitialConfigType,
} from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { PlainTextPlugin } from "@lexical/react/LexicalPlainTextPlugin";
import LexicalErrorBoundary from "@lexical/react/LexicalErrorBoundary";
import { mergeRegister } from "@lexical/utils";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  CAN_UNDO_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  type EditorState,
  type LexicalEditor,
} from "lexical";
import DraftReadyPlugin from "@/components/drops/create/lexical/plugins/DraftReadyPlugin";

jest.unmock("lexical");

const textOf = (state: EditorState) =>
  state.read(() => $getRoot().getTextContent());

// As the composer starts an edit: the entry's words, or nothing.
const startingWith = (words: string | null): InitialConfigType => ({
  namespace: "draft-ready-test",
  onError: (error) => {
    throw error;
  },
  editorState: words
    ? () => {
        $getRoot().append(
          $createParagraphNode().append($createTextNode(words))
        );
      }
    : null,
});

function Editor({
  words,
  onReady,
}: {
  readonly words: string | null;
  readonly onReady: (editorState: EditorState) => void;
}) {
  return (
    <LexicalComposer initialConfig={startingWith(words)}>
      <PlainTextPlugin
        contentEditable={<ContentEditable ariaLabel="Words" />}
        placeholder={null}
        ErrorBoundary={LexicalErrorBoundary}
      />
      <DraftReadyPlugin onReady={onReady} />
    </LexicalComposer>
  );
}

it("reports the editor's start once, with the words it began with", async () => {
  const onReady = jest.fn();
  const { rerender } = render(
    <Editor words="The entry's words" onReady={onReady} />
  );
  await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
  expect(textOf(onReady.mock.calls[0][0])).toBe("The entry's words");

  // Each render of the composer passes a new callback: none reports again.
  const later = jest.fn();
  rerender(<Editor words="The entry's words" onReady={later} />);
  await act(async () => {});
  expect(later).not.toHaveBeenCalled();
  expect(onReady).toHaveBeenCalledTimes(1);
});

it("reports an empty start once when the editor begins without words", async () => {
  const onReady = jest.fn();
  render(<Editor words={null} onReady={onReady} />);
  await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
  expect(textOf(onReady.mock.calls[0][0])).toBe("");
});

// What the test sees of an editor that keeps history: the editor, each
// undo state the history announces, and how many committed updates
// changed a node. Only those can give the history something to undo.
const watched: {
  editor: LexicalEditor | null;
  canUndo: boolean[];
  edits: number;
} = { editor: null, canUndo: [], edits: 0 };

function HistoryWatch() {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => {
    watched.editor = editor;
    return mergeRegister(
      editor.registerCommand(
        CAN_UNDO_COMMAND,
        (canUndo) => {
          watched.canUndo.push(canUndo);
          return false;
        },
        COMMAND_PRIORITY_CRITICAL
      ),
      editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
        if (dirtyElements.size > 0 || dirtyLeaves.size > 0) {
          watched.edits += 1;
        }
      }),
      () => {
        watched.editor = null;
      }
    );
  }, [editor]);
  return null;
}

function EditorWithHistory({
  reports,
  onReady,
}: {
  readonly reports: boolean;
  readonly onReady: (editorState: EditorState) => void;
}) {
  return (
    <LexicalComposer initialConfig={startingWith("The entry's words")}>
      <PlainTextPlugin
        contentEditable={<ContentEditable ariaLabel="Words" />}
        placeholder={null}
        ErrorBoundary={LexicalErrorBoundary}
      />
      <HistoryPlugin />
      <HistoryWatch />
      {reports && <DraftReadyPlugin onReady={onReady} />}
    </LexicalComposer>
  );
}

it("leaves nothing to undo when it reports in an editor that keeps history", async () => {
  const onReady = jest.fn();
  const { rerender } = render(
    <EditorWithHistory reports={false} onReady={onReady} />
  );
  await waitFor(() => expect(watched.editor).not.toBeNull());
  const editor = watched.editor;
  if (!editor) throw new Error("Expected the editor");
  // The author places the caret, which changes no node: the history now
  // holds a state, and a later change could be undone back to it. jsdom
  // has no layout, so the update does not scroll to the caret.
  act(() => {
    editor.update(() => $getRoot().selectEnd(), {
      discrete: true,
      tag: "skip-scroll-into-view",
    });
  });
  watched.canUndo = [];
  watched.edits = 0;
  rerender(<EditorWithHistory reports onReady={onReady} />);
  // The plugin's update commits, whether or not it reports.
  await waitFor(() => expect(watched.edits).toBe(1));
  expect(watched.canUndo).not.toContain(true);
});
