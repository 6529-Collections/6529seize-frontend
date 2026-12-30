import EnterKeyPlugin from "@/components/drops/create/lexical/plugins/enter/EnterKeyPlugin";
import { $createLinkNode, LinkNode } from "@lexical/link";
import {
  $createListItemNode,
  $createListNode,
  ListItemNode,
  ListNode,
} from "@lexical/list";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import LexicalErrorBoundary from "@lexical/react/LexicalErrorBoundary";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { $createHeadingNode, HeadingNode } from "@lexical/rich-text";
import { act, renderHook, screen } from "@testing-library/react";
import { $createTextNode, $getRoot, KEY_ENTER_COMMAND } from "lexical";

jest.unmock("lexical");
jest.mock("@/hooks/isMobileDevice", () => () => false);
jest.mock("@/hooks/useCapacitor", () => () => ({ isCapacitor: false }));

function renderComposer() {
  const submit = jest.fn();
  const { result } = renderHook(useLexicalComposerContext, {
    wrapper: ({ children }) => (
      <LexicalComposer
        initialConfig={{
          namespace: "EnterKeyPluginTest",
          nodes: [HeadingNode, LinkNode, ListNode, ListItemNode],
          onError: (error) => {
            throw error;
          },
        }}
      >
        <RichTextPlugin
          contentEditable={<ContentEditable />}
          placeholder={null}
          ErrorBoundary={LexicalErrorBoundary}
        />
        <ListPlugin />
        <EnterKeyPlugin
          disabled={false}
          canSubmitWithEnter={() => true}
          handleSubmit={submit}
        />
        {children}
      </LexicalComposer>
    ),
  });
  const [editor] = result.current;
  const update = (change: () => void) =>
    act(() => editor.update(change, { discrete: true }));
  const enter = (shiftKey = false) =>
    update(() => {
      editor.dispatchCommand(
        KEY_ENTER_COMMAND,
        new KeyboardEvent("keydown", {
          key: "Enter",
          shiftKey,
          cancelable: true,
        })
      );
    });
  return { enter, submit, update };
}

describe("EnterKeyPlugin in the Wave composer", () => {
  it("continues a list from linked text, exits an empty item and then allows submission", () => {
    const { enter, submit, update } = renderComposer();
    update(() => {
      const text = $createTextNode("First");
      const link = $createLinkNode("https://example.com").append(text);
      const item = $createListItemNode().append(link);
      $getRoot().clear().append($createListNode("bullet").append(item));
      text.selectEnd();
    });

    enter();
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link")).toHaveTextContent("First");

    enter();
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("list").nextElementSibling).toBe(
      screen.getByRole("paragraph")
    );

    enter();
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("starts a paragraph after a heading with Shift+Enter without submitting", () => {
    const { enter, submit, update } = renderComposer();
    update(() => {
      const title = $createTextNode("Title");
      $getRoot().clear().append($createHeadingNode("h2").append(title));
      title.selectEnd();
    });

    enter(true);
    expect(submit).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "Title" }).nextElementSibling
    ).toBe(screen.getByRole("paragraph"));
  });
});
