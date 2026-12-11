import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  $getRoot,
  $isElementNode,
  type LexicalEditor,
  type LexicalNode,
} from "lexical";
import { EmojiNode } from "@/components/drops/create/lexical/nodes/EmojiNode";
import EditDropLexical from "@/components/waves/drops/EditDropLexical";
import { EmojiProvider, useEmoji } from "@/contexts/EmojiContext";

jest.unmock("lexical");

// The native emoji data, with one emoji: :smile:. It is a plain object, so
// it also has the members every object has, such as "constructor".
jest.mock("@emoji-mart/data", () => ({
  __esModule: true,
  default: {
    emojis: {
      smile: {
        id: "smile",
        name: "Smiling face",
        keywords: "smile",
        skins: [{ native: "\u{1F604}" }],
      },
    },
  },
}));

// The custom emoji list, fetched. It is empty, so the editor knows :smile:
// only.
const mockFetch = jest.fn();
global.fetch = mockFetch;
const customEmojiList = () => ({ ok: true, json: async () => [] });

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

// Drops the editor can write otherwise than their text with nothing
// changed: a format ends at an emoji node, and EmojiPlugin adds a space
// after an emoji it makes in a code block. The last column is what the
// drop shows once it has loaded.
const REWRITTEN_ROWS: [string, string, string][] = [
  ["a bold emoji code", "**GM :smile:**", `GM ${SMILE}`],
  ["a bold time", "**at 10:30:45**", "at 10:30:45"],
  ["an italic emoji code", "*:smile:*", SMILE],
  ["an emoji code in a code block", "```\n:smile:\n```", SMILE],
];

const editorOrThrow = (): LexicalEditor => {
  const editor = mockEditor.current;
  if (!editor) throw new Error("Expected the editor");
  return editor;
};

// Opens a drop in the editor, with the emoji catalogs around it.
const openDrop = (initialContent: string) => {
  const onSave = jest.fn();
  const onCancel = jest.fn();
  render(
    <EditDropLexical
      {...editorProps}
      initialContent={initialContent}
      onSave={onSave}
      onCancel={onCancel}
    />,
    { wrapper: EmojiProvider }
  );
  return { onSave, onCancel };
};

// Waits until the drop shows this text.
const expectShown = async (text: string) => {
  await waitFor(() =>
    expect(screen.getByLabelText("Edit message")).toHaveTextContent(text)
  );
};

// Adds words at the end of the drop, as typing them would.
const appendWords = async (words: string) => {
  const editor = editorOrThrow();
  await act(async () => {
    editor.update(
      () => {
        $getRoot().selectEnd().insertText(words);
      },
      { discrete: true }
    );
  });
};

// Changes a word of the drop, as typing over it would.
const changeWord = async (from: string, to: string) => {
  const editor = editorOrThrow();
  await act(async () => {
    editor.update(
      () => {
        for (const node of $getRoot().getAllTextNodes()) {
          const text = node.getTextContent();
          if (text.includes(from)) {
            node.setTextContent(text.replace(from, to));
          }
        }
      },
      { discrete: true }
    );
  });
};

const save = async () => {
  await userEvent.setup().click(screen.getByRole("button", { name: "save" }));
};

// The ids of the emoji nodes in the drop, in order.
const emojiIdsInDrop = () => {
  const ids: string[] = [];
  const visit = (node: LexicalNode) => {
    if (node instanceof EmojiNode) {
      ids.push(node.__emojiId);
    }
    if ($isElementNode(node)) {
      node.getChildren().forEach(visit);
    }
  };
  const editorState = editorOrThrow().getEditorState();
  editorState.read(() => visit($getRoot()));
  return ids;
};

// Loads both emoji catalogs, as on a page that has shown emoji before the
// drop opens.
const loadEmojiCatalogs = async () => {
  const { result, unmount } = renderHook(() => useEmoji(), {
    wrapper: EmojiProvider,
  });
  await act(async () => {
    await result.current.loadEmojiData();
  });
  unmount();
};

// Holds the custom emoji list back; the native data still arrives. The
// function it returns lets the list arrive, and then both catalogs have
// loaded.
const holdCustomEmojiList = () => {
  let arrive: () => void = () => undefined;
  mockFetch.mockReturnValueOnce(
    new Promise((resolve) => {
      arrive = () => resolve(customEmojiList());
    })
  );
  return async () => {
    await act(async () => {
      arrive();
      // Lets the list's promises settle.
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
};

// The editor commits updates in a microtask, and while its root has focus
// a commit scrolls the selection into view. That measures a Range's
// layout, which jsdom lacks, so without this stub those commits throw in
// tests where the editor got focus first. The stub returns the zero rect
// that jsdom gives an element.
const rangeRectDescriptor = Object.getOwnPropertyDescriptor(
  Range.prototype,
  "getBoundingClientRect"
);

beforeAll(() => {
  Range.prototype.getBoundingClientRect = () =>
    document.body.getBoundingClientRect();
});

afterAll(() => {
  if (rangeRectDescriptor === undefined) {
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
  } else {
    Object.defineProperty(
      Range.prototype,
      "getBoundingClientRect",
      rangeRectDescriptor
    );
  }
});

beforeEach(() => {
  globalThis.__resetEmojiContextCachesForTests?.();
  mockFetch.mockReset();
  mockFetch.mockResolvedValue(customEmojiList());
});

describe("editing a drop with an emoji code", () => {
  beforeEach(async () => {
    await loadEmojiCatalogs();
  });

  it("keeps an emoji code when other words of the drop change", async () => {
    const { onSave, onCancel } = openDrop("hello :smile: world");
    // The drop has loaded: its emoji shows.
    expect(await screen.findByText(SMILE)).toBeInTheDocument();

    await appendWords(" again");
    await save();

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
      const { onSave, onCancel } = openDrop(words);
      // The drop has loaded: the emoji, or the code as typed, shows.
      expect(await screen.findByText(shown)).toBeInTheDocument();

      await save();

      expect(onSave).not.toHaveBeenCalled();
      expect(onCancel).toHaveBeenCalledTimes(1);
    }
  );

  it.each(REWRITTEN_ROWS)(
    "does not save a drop with %s when nothing changed",
    async (_label, words, shown) => {
      const { onSave, onCancel } = openDrop(words);
      // The drop has loaded, and any emoji in it shows.
      await expectShown(shown);

      await save();

      expect(onSave).not.toHaveBeenCalled();
      expect(onCancel).toHaveBeenCalledTimes(1);
    }
  );

  it("saves a drop with a bold emoji code when a word in it changes", async () => {
    const { onSave, onCancel } = openDrop("**GM :smile:** world");
    await expectShown(`GM ${SMILE} world`);

    await changeWord("world", "there");
    await save();

    // The bold ends at the emoji node, as on any save of this drop.
    expect(onSave).toHaveBeenCalledWith("**GM** :smile: there", [], [], []);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("keeps a time, an unknown code and a member every object has as text", async () => {
    const { onSave, onCancel } = openDrop(
      "**at 10:30:45** :foo: :constructor: ok"
    );
    await expectShown("at 10:30:45 :foo:");
    // No code here names an emoji, so none became an emoji node.
    expect(emojiIdsInDrop()).toEqual([]);
    expect(screen.getByLabelText("Edit message")).toHaveTextContent(
      "at 10:30:45 :foo: :constructor: ok"
    );

    await appendWords(" again");
    await save();

    expect(onSave).toHaveBeenCalledWith(
      "**at 10:30:45** :foo: :constructor: ok again",
      [],
      [],
      []
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("keeps an emoji code in drop text that arrives after the editor opens", async () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    const { rerender } = render(
      <EditDropLexical
        {...editorProps}
        initialContent=""
        onSave={onSave}
        onCancel={onCancel}
      />,
      { wrapper: EmojiProvider }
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
    await save();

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

describe("editing a drop before the emoji catalogs have loaded", () => {
  let letCustomListArrive: () => Promise<void>;

  beforeEach(() => {
    letCustomListArrive = holdCustomEmojiList();
  });

  it.each(REWRITTEN_ROWS)(
    "does not save a drop with %s when nothing changed",
    async (_label, words, shown) => {
      const { onSave, onCancel } = openDrop(words);
      // The drop has loaded, and any emoji in it shows.
      await expectShown(shown);

      await save();

      expect(onSave).not.toHaveBeenCalled();
      expect(onCancel).toHaveBeenCalledTimes(1);
    }
  );

  it("loads every code as an emoji node and saves plain words as written", async () => {
    const { onSave, onCancel } = openDrop("at 10:30:45 :foo: ok");
    await expectShown("at 10:30:45 :foo: ok");
    expect(emojiIdsInDrop()).toEqual(["30", "foo"]);

    await appendWords(" again");
    await save();

    expect(onSave).toHaveBeenCalledWith(
      "at 10:30:45 :foo: ok again",
      [],
      [],
      []
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("does not save a drop in plain words when nothing changed", async () => {
    const { onSave, onCancel } = openDrop("at 10:30:45 :foo: ok");
    await expectShown("at 10:30:45 :foo: ok");

    await save();

    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("does not save a drop when the catalogs load after it opens and nothing changed", async () => {
    const { onSave, onCancel } = openDrop("```\n:smile:\n```");
    // The native data has arrived: EmojiPlugin made an emoji of the code in
    // the block, with a space after it.
    await expectShown(SMILE);
    expect(emojiIdsInDrop()).toEqual(["smile"]);
    await letCustomListArrive();

    await save();

    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps a change made before the catalogs load", async () => {
    const { onSave, onCancel } = openDrop("hello :smile: world");
    await expectShown(`hello ${SMILE} world`);

    await appendWords(" again");
    await letCustomListArrive();
    await save();

    expect(onSave).toHaveBeenCalledWith(
      "hello :smile: world again",
      [],
      [],
      []
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it.each(["constructor", "toString"])(
    "shows :%s:, a member every object has, as written",
    async (name) => {
      openDrop(`:smile: :${name}:`);
      // The native data has arrived: the known code shows as its emoji.
      await expectShown(SMILE);

      expect(screen.getByText(`:${name}:`)).toBeInTheDocument();
    }
  );
});
