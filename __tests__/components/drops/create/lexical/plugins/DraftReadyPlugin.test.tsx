import { act, render, waitFor } from "@testing-library/react";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { PlainTextPlugin } from "@lexical/react/LexicalPlainTextPlugin";
import LexicalErrorBoundary from "@lexical/react/LexicalErrorBoundary";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type EditorState,
} from "lexical";
import DraftReadyPlugin from "@/components/drops/create/lexical/plugins/DraftReadyPlugin";

jest.unmock("lexical");

const textOf = (state: EditorState) =>
  state.read(() => $getRoot().getTextContent());

function Editor({
  words,
  onReady,
}: {
  readonly words: string | null;
  readonly onReady: (editorState: EditorState) => void;
}) {
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "draft-ready-test",
        onError: (error) => {
          throw error;
        },
        // As the composer starts an edit: the entry's words, or nothing.
        editorState: words
          ? () => {
              $getRoot().append(
                $createParagraphNode().append($createTextNode(words))
              );
            }
          : null,
      }}
    >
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
