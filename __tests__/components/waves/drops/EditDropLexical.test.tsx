import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApiDropMentionedUser } from "@/generated/models/ApiDropMentionedUser";
import { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";

type MentionSelectHandler = (user: {
  mentioned_profile_id: string;
  handle_in_content: string;
}) => void;

const useDeviceInfoMock = jest.fn(() => ({
  isApp: false,
  isMobileDevice: false,
}));
const mockContainsDisallowedLink = jest.fn((_text: string) => false);

const rootMock = {
  getChildren: jest.fn(() => [] as unknown[]),
  getAllTextNodes: jest.fn(() => [] as unknown[]),
  selectEnd: jest.fn(),
};
const getRootMock = jest.fn(() => rootMock);
const editorMock = {
  update: jest.fn(),
  setEditable: jest.fn(),
  isComposing: jest.fn(() => false),
  getEditorState: jest.fn(() => ({
    read: (fn: () => void) => fn(),
  })),
  registerCommand: jest.fn(
    (_command: string, _handler: (event: KeyboardEvent) => boolean) => jest.fn()
  ),
  focus: jest.fn(),
  getRootElement: jest.fn(() =>
    document.querySelector<HTMLElement>('[data-testid="content-editable"]')
  ),
};

function dispatchKey(key: "ENTER" | "ESCAPE", options?: KeyboardEventInit) {
  const call = editorMock.registerCommand.mock.calls.findLast(
    ([command]) => command === `KEY_${key}_COMMAND`
  );
  if (!call) throw new Error(`Missing keyboard handler for ${key}`);
  return call[1](new KeyboardEvent("keydown", options));
}

let mentionSelectHandler: MentionSelectHandler | null = null;
const expandMentionAliasesMock = jest.fn(async () => ({
  completed: true,
  editorState: editorMock.getEditorState(),
}));
let markdownShortcutTransformers: unknown[] = [];

jest.mock("@lexical/react/LexicalTabIndentationPlugin", () => ({
  TabIndentationPlugin: () => null,
}));
jest.mock("@lexical/table", () => ({
  TableNode: class {},
  TableCellNode: class {},
  TableRowNode: class {},
}));
jest.mock(
  "@/components/drops/create/lexical/plugins/SelectAllContentsPlugin",
  () => () => null
);
jest.mock("@/components/drops/create/lexical/plugins/MaxLengthPlugin", () => ({
  MaxLengthPlugin: () => null,
}));
jest.mock("@/hooks/useCapacitor", () => () => ({ isCapacitor: false }));
jest.mock("@lexical/list", () => ({
  ListNode: class MockListNode {},
  ListItemNode: class MockListItemNode {},
}));
jest.mock("@lexical/rich-text", () => ({
  HeadingNode: class MockHeadingNode {},
  QuoteNode: class MockQuoteNode {},
}));
jest.mock("@lexical/react/LexicalHorizontalRuleNode", () => ({
  HorizontalRuleNode: class MockHorizontalRuleNode {},
}));
jest.mock("@lexical/code", () => ({
  CodeHighlightNode: class MockCodeHighlightNode {},
  CodeNode: class MockCodeNode {},
  $isCodeNode: () => false,
}));
jest.mock("@lexical/link", () => ({
  AutoLinkNode: class MockAutoLinkNode {},
  LinkNode: class MockLinkNode {},
}));
jest.mock("@lexical/react/LexicalComposer", () => ({
  LexicalComposer: ({ children }: any) => (
    <div data-testid="lexical-composer">{children}</div>
  ),
}));
jest.mock("@lexical/react/LexicalRichTextPlugin", () => ({
  RichTextPlugin: ({ contentEditable, placeholder }: any) => (
    <div data-testid="rich-text-plugin">
      {contentEditable}
      {placeholder}
    </div>
  ),
}));
jest.mock("@lexical/react/LexicalContentEditable", () => ({
  ContentEditable: ({ ariaLabel, className, style }: any) => (
    <div
      data-testid="content-editable"
      aria-label={ariaLabel}
      className={className}
      style={style}
      contentEditable="true"
      tabIndex={-1}
      suppressContentEditableWarning
    />
  ),
}));
jest.mock("@lexical/react/LexicalErrorBoundary", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@lexical/react/LexicalHistoryPlugin", () => ({
  HistoryPlugin: () => null,
}));
jest.mock("@lexical/react/LexicalOnChangePlugin", () => ({
  OnChangePlugin: ({ onChange }: any) => {
    React.useEffect(() => {
      const mockEditorState = {
        read: (fn: () => void) => fn(),
      };
      onChange(mockEditorState);
    }, [onChange]);
    return null;
  },
}));
jest.mock(
  "@/components/drops/create/lexical/plugins/MarkdownShortcutPlugin",
  () => ({
    MarkdownShortcutPlugin: ({ transformers }: { transformers: unknown[] }) => {
      markdownShortcutTransformers = transformers;
      return null;
    },
  })
);
jest.mock("@lexical/react/LexicalListPlugin", () => ({
  ListPlugin: () => null,
}));
jest.mock("@lexical/react/LexicalLinkPlugin", () => ({
  LinkPlugin: () => null,
}));
jest.mock(
  "@/components/drops/create/lexical/plugins/PlainTextPastePlugin",
  () => ({
    __esModule: true,
    default: () => null,
  })
);
jest.mock(
  "@/components/drops/create/lexical/plugins/emoji/EmojiPlugin",
  () => ({
    __esModule: true,
    default: () => null,
  })
);
jest.mock(
  "@/components/drops/create/lexical/plugins/RootBlockGuardPlugin",
  () => ({
    __esModule: true,
    default: () => null,
  })
);
jest.mock("@/components/drops/create/lexical/utils/rootContent", () => ({
  $selectEndOfRootBlock: jest.fn(),
}));
jest.mock("@/components/waves/CreateDropEmojiPicker", () => ({
  __esModule: true,
  default: () => <div data-testid="emoji-picker" />,
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => useDeviceInfoMock(),
}));
jest.mock(
  "@/components/drops/create/lexical/plugins/mentions/MentionsPlugin",
  () => {
    const React = require("react");
    return {
      __esModule: true,
      default: React.forwardRef(({ onSelect }: any, ref: any) => {
        mentionSelectHandler = onSelect;
        React.useImperativeHandle(ref, () => ({
          isMentionsOpen: jest.fn(() => false),
          expandMentionAliases: expandMentionAliasesMock,
        }));
        return <div data-testid="mentions-plugin" />;
      }),
    };
  }
);
jest.mock(
  "@/components/drops/create/lexical/plugins/waves/WaveMentionsPlugin",
  () => {
    const React = require("react");
    return {
      __esModule: true,
      default: React.forwardRef((_props: any, ref: any) => {
        React.useImperativeHandle(ref, () => ({
          isWaveMentionsOpen: jest.fn(() => false),
        }));
        return <div data-testid="wave-mentions-plugin" />;
      }),
    };
  }
);
jest.mock("@/components/drops/create/lexical/nodes/MentionNode", () => ({
  MentionNode: class MockMentionNode {},
  $createMentionNode: jest.fn(() => ({ type: "mention" })),
  $isMentionNode: jest.fn((node) => node?.type === "mention"),
}));
const { $createMentionNode: createMentionNodeMock } = jest.requireMock(
  "@/components/drops/create/lexical/nodes/MentionNode"
) as { $createMentionNode: jest.Mock };
jest.mock("@/components/drops/create/lexical/nodes/GroupMentionNode", () => ({
  GroupMentionNode: class MockGroupMentionNode {},
}));
jest.mock("@/components/drops/create/lexical/nodes/HashtagNode", () => ({
  HashtagNode: class MockHashtagNode {},
}));
jest.mock("@/components/drops/create/lexical/nodes/EmojiNode", () => ({
  EmojiNode: class MockEmojiNode {},
}));
jest.mock("@/components/drops/create/lexical/ExampleTheme", () => ({
  __esModule: true,
  default: {},
}));
jest.mock(
  "@/components/drops/create/lexical/transformers/GroupMentionTransformer",
  () => ({
    GROUP_MENTION_TRANSFORMER: {},
  })
);
const { GROUP_MENTION_TRANSFORMER: groupMentionTransformerMock } =
  jest.requireMock(
    "@/components/drops/create/lexical/transformers/GroupMentionTransformer"
  ) as { GROUP_MENTION_TRANSFORMER: unknown };
jest.mock(
  "@/components/drops/create/lexical/transformers/HastagTransformer",
  () => ({
    HASHTAG_TRANSFORMER: {},
  })
);
jest.mock(
  "@/components/drops/create/lexical/transformers/markdownTransformers",
  () => ({
    SAFE_MARKDOWN_TRANSFORMERS_WITHOUT_CODE: [],
  })
);
jest.mock("@lexical/react/LexicalComposerContext", () => ({
  useLexicalComposerContext: () => [editorMock],
}));
jest.mock("@lexical/markdown", () => ({
  __esModule: true,
  $convertFromMarkdownString: jest.fn(),
}));
const { $convertFromMarkdownString: convertFromMarkdownStringMock } =
  jest.requireMock("@lexical/markdown") as {
    $convertFromMarkdownString: jest.Mock;
  };

jest.mock("@/components/waves/drops/normalizeDropMarkdown", () => ({
  __esModule: true,
  default: jest.fn((value: string) => value),
  normalizeDropMarkdown: jest.fn((value: string) => value),
  exportDropMarkdown: jest.fn(() => "mock markdown"),
}));
const {
  normalizeDropMarkdown: normalizeDropMarkdownMock,
  exportDropMarkdown: exportDropMarkdownMock,
} = jest.requireMock("@/components/waves/drops/normalizeDropMarkdown") as {
  normalizeDropMarkdown: jest.Mock;
  exportDropMarkdown: jest.Mock;
};
jest.mock(
  "@/components/drops/view/part/dropPartMarkdown/linkPreviewDetection",
  () => ({
    containsDisallowedLink: (text: string) => mockContainsDisallowedLink(text),
  })
);
jest.mock(
  "@/components/drops/create/lexical/utils/groupMentionDetection",
  () => ({
    getMentionedGroupsFromEditorState: jest.fn(() => []),
  })
);
const {
  getMentionedGroupsFromEditorState: getMentionedGroupsFromEditorStateMock,
} = jest.requireMock(
  "@/components/drops/create/lexical/utils/groupMentionDetection"
) as {
  getMentionedGroupsFromEditorState: jest.Mock;
};
jest.mock("lexical", () => ({
  $getRoot: getRootMock,
  $getSelection: () => null,
  $isRangeSelection: () => false,
  COMMAND_PRIORITY_HIGH: 4,
  KEY_ENTER_COMMAND: "KEY_ENTER_COMMAND",
  KEY_ESCAPE_COMMAND: "KEY_ESCAPE_COMMAND",
  TextNode: class MockTextNode {},
  $createParagraphNode: jest.fn(() => ({
    append: jest.fn(),
    replace: jest.fn(),
  })),
  $createTextNode: jest.fn(() => ({
    setTextContent: jest.fn(),
    insertAfter: jest.fn(),
    insertBefore: jest.fn(),
    remove: jest.fn(),
    getTextContent: jest.fn(() => ""),
  })),
  $isElementNode: jest.fn(() => false),
  $isCodeNode: jest.fn(() => false),
}));

const EditDropLexical =
  require("@/components/waves/drops/EditDropLexical").default;

describe("EditDropLexical", () => {
  const defaultProps = {
    initialContent: "Initial content here",
    initialMentions: [] as ApiDropMentionedUser[],
    initialGroupMentions: [],
    initialWaveMentions: [],
    canMentionAll: true,
    waveId: "wave-123",
    isSaving: false,
    onSave: jest.fn(),
    onCancel: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    exportDropMarkdownMock.mockReturnValue("mock markdown");
    normalizeDropMarkdownMock.mockImplementation((value: string) => value);
    getMentionedGroupsFromEditorStateMock.mockReturnValue([]);
    convertFromMarkdownStringMock.mockReset();
    rootMock.getChildren.mockReturnValue([]);
    rootMock.getAllTextNodes.mockReturnValue([]);
    expandMentionAliasesMock.mockResolvedValue({
      completed: true,
      editorState: editorMock.getEditorState(),
    });
    mentionSelectHandler = null;
    mockContainsDisallowedLink.mockReturnValue(false);
    useDeviceInfoMock.mockReturnValue({
      isApp: false,
      isMobileDevice: false,
    });
    markdownShortcutTransformers = [];
  });

  it("renders placeholder text and emoji picker", () => {
    render(<EditDropLexical {...defaultProps} />);
    expect(screen.getByText("Edit message...")).toBeInTheDocument();
    expect(screen.getByTestId("emoji-picker")).toBeInTheDocument();
  });

  it("gives the editable region an accessible name", () => {
    render(<EditDropLexical {...defaultProps} />);
    expect(screen.getByLabelText("Edit message")).toBe(
      screen.getByTestId("content-editable")
    );
  });

  it("focuses its own editor when another editable appears first on the page", async () => {
    render(
      <>
        <div
          contentEditable
          tabIndex={-1}
          suppressContentEditableWarning
          data-testid="other-editor"
        />
        <EditDropLexical {...defaultProps} />
      </>
    );

    await waitFor(() =>
      expect(screen.getByTestId("content-editable")).toHaveFocus()
    );
    expect(screen.getByTestId("other-editor")).not.toHaveFocus();
  });

  it("keeps global mentions for import and export but not live typing", () => {
    editorMock.update.mockImplementationOnce((callback: () => void) =>
      callback()
    );
    render(<EditDropLexical {...defaultProps} canMentionAll={false} />);

    expect(markdownShortcutTransformers).not.toContain(
      groupMentionTransformerMock
    );
    expect(convertFromMarkdownStringMock).toHaveBeenCalledWith(
      "Initial content here",
      expect.arrayContaining([groupMentionTransformerMock])
    );
    expect(exportDropMarkdownMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.arrayContaining([groupMentionTransformerMock])
    );
  });

  it.each([
    ["@[", "alice]"],
    ["@", "[T-name_123]"],
    ["@[T", "-name_123]"],
    ["@[t-", "abcdefghijklm]"],
    ["@[id-0x12", `${"ab".repeat(19)}]`],
  ])("preserves the original id when joining %s and %s", (left, right) => {
    const handle = (left + right).slice(2, -1);
    const parentNode = {};
    const currentNode = {
      getTextContent: jest.fn(() => `hello ${left}`),
      getParent: jest.fn(() => parentNode),
      getNextSibling: jest.fn(),
      setTextContent: jest.fn(),
      insertAfter: jest.fn(),
      remove: jest.fn(),
    };
    const nextNode = {
      getTextContent: jest.fn(() => `${right}!`),
      getParent: jest.fn(() => parentNode),
      setTextContent: jest.fn(),
      insertBefore: jest.fn(),
      remove: jest.fn(),
    };
    currentNode.getNextSibling.mockReturnValue(nextNode);
    editorMock.update.mockImplementationOnce((callback: () => void) =>
      callback()
    );
    rootMock.getAllTextNodes.mockReturnValueOnce([currentNode, nextNode]);

    render(
      <EditDropLexical
        {...defaultProps}
        initialContent={`hello @[${handle}]!`}
        initialMentions={[
          {
            mentioned_profile_id: "profile-original",
            handle_in_content: handle.toUpperCase(),
          },
        ]}
      />
    );

    expect(createMentionNodeMock).toHaveBeenCalledWith(
      `@${handle}`,
      "profile-original"
    );
    expect(currentNode.setTextContent).toHaveBeenCalledWith("hello ");
    expect(nextNode.setTextContent).toHaveBeenCalledWith("!");
  });

  it("does not reconstruct split mentions across block boundaries", () => {
    const currentNode = {
      getTextContent: jest.fn(() => "hello @["),
      getParent: jest.fn(() => ({ key: "first-block" })),
      getNextSibling: jest.fn(),
    };
    const nextNode = {
      getTextContent: jest.fn(() => "alice]!"),
      getParent: jest.fn(() => ({ key: "second-block" })),
    };
    currentNode.getNextSibling.mockReturnValue(nextNode);
    editorMock.update.mockImplementationOnce((callback: () => void) =>
      callback()
    );
    rootMock.getAllTextNodes.mockReturnValueOnce([
      currentNode,
      nextNode,
    ] as any);

    render(
      <EditDropLexical
        {...defaultProps}
        initialContent="hello @[\nalice]!"
        initialMentions={[
          {
            mentioned_profile_id: "profile-alice",
            handle_in_content: "Alice",
          },
        ]}
      />
    );

    expect(createMentionNodeMock).not.toHaveBeenCalled();
  });

  it("saves updated markdown together with unique mentions", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("updated markdown");
    rootMock.getAllTextNodes.mockReturnValue([
      {
        type: "mention",
        getTextContent: () => "@user1",
        getMentionedProfileId: () => "profile-1",
      },
    ]);

    render(
      <EditDropLexical {...defaultProps} onSave={onSave} onCancel={onCancel} />
    );

    expect(mentionSelectHandler).toBeTruthy();
    const mention = {
      mentioned_profile_id: "profile-1",
      handle_in_content: "user1",
    };

    await act(async () => {
      mentionSelectHandler?.(mention);
      mentionSelectHandler?.(mention);
    });

    const saveButton = screen.getByRole("button", { name: /save/i });
    await user.click(saveButton);

    expect(onSave).toHaveBeenCalledWith(
      "updated markdown",
      [{ mentioned_profile_id: "profile-1", handle_in_content: "user1" }],
      [],
      []
    );
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("keeps mention metadata by profile id when its rendered handle changes", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    exportDropMarkdownMock.mockReturnValue("updated markdown");
    rootMock.getAllTextNodes.mockReturnValue([
      {
        type: "mention",
        getTextContent: () => "@renamed-user",
        getMentionedProfileId: () => "profile-1",
      },
    ]);

    render(
      <EditDropLexical
        {...defaultProps}
        initialMentions={[
          {
            mentioned_profile_id: "profile-1",
            handle_in_content: "old-user",
          },
        ]}
        onSave={onSave}
      />
    );

    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(onSave).toHaveBeenCalledWith(
      "updated markdown",
      [
        {
          mentioned_profile_id: "profile-1",
          handle_in_content: "renamed-user",
        },
      ],
      [],
      []
    );
  });

  it("saves surviving chain mentions without restoring a deleted namesake", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const generated = `id-0x${"ab".repeat(20)}`;
    const updated = `hello @[T-name_123] @[${generated}]`;
    const retained = [
      { mentioned_profile_id: "test-id", handle_in_content: "T-name_123" },
      { mentioned_profile_id: "generated-id", handle_in_content: generated },
    ];
    exportDropMarkdownMock.mockReturnValue(updated);
    rootMock.getAllTextNodes.mockReturnValue(
      retained.map((mention) => ({
        type: "mention",
        getTextContent: () => `@${mention.handle_in_content}`,
        getMentionedProfileId: () => mention.mentioned_profile_id,
      }))
    );

    render(
      <EditDropLexical
        {...defaultProps}
        initialContent={`${updated} @[name_123]`}
        initialMentions={[
          ...retained,
          {
            mentioned_profile_id: "ordinary-id",
            handle_in_content: "name_123",
          },
        ]}
        onSave={onSave}
      />
    );

    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(onSave).toHaveBeenCalledWith(updated, retained, [], []);
  });

  it("removes stale mention metadata when its mention node was deleted", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    exportDropMarkdownMock.mockReturnValue("updated markdown");

    render(
      <EditDropLexical
        {...defaultProps}
        initialMentions={[
          {
            mentioned_profile_id: "profile-1",
            handle_in_content: "user1",
          },
        ]}
        onSave={onSave}
      />
    );

    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(onSave).toHaveBeenCalledWith("updated markdown", [], [], []);
  });

  it("ignores a second save while alias expansion is in progress", async () => {
    const onSave = jest.fn();
    exportDropMarkdownMock.mockReturnValue("updated markdown");
    let finishExpansion:
      | ((value: {
          completed: true;
          editorState: ReturnType<typeof editorMock.getEditorState>;
        }) => void)
      | null = null;
    expandMentionAliasesMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishExpansion = resolve;
        })
    );

    render(<EditDropLexical {...defaultProps} onSave={onSave} />);

    const saveButton = screen.getByRole("button", { name: /save/i });
    saveButton.click();
    saveButton.click();

    expect(expandMentionAliasesMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishExpansion?.({
        completed: true,
        editorState: editorMock.getEditorState(),
      });
    });

    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("does not create group mention metadata from raw markdown text", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("Use `@all` here");

    render(
      <EditDropLexical
        {...defaultProps}
        initialContent="Initial content here"
        initialGroupMentions={[]}
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    const saveButton = screen.getByRole("button", { name: /save/i });
    await user.click(saveButton);

    expect(onSave).toHaveBeenCalledWith("Use `@all` here", [], [], []);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("saves group mention metadata from editor group mention nodes", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("@all");
    getMentionedGroupsFromEditorStateMock.mockReturnValue([
      ApiDropGroupMention.All,
    ]);

    render(
      <EditDropLexical
        {...defaultProps}
        initialContent="Initial content here"
        initialGroupMentions={[]}
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    const saveButton = screen.getByRole("button", { name: /save/i });
    await user.click(saveButton);

    expect(onSave).toHaveBeenCalledWith(
      "@all",
      [],
      [ApiDropGroupMention.All],
      []
    );
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("backfills permission-group metadata on an otherwise unchanged edit", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("@admins");
    getMentionedGroupsFromEditorStateMock.mockReturnValue([
      ApiDropGroupMention.Admins,
    ]);

    render(
      <EditDropLexical
        {...defaultProps}
        initialContent="@admins"
        initialGroupMentions={[]}
        canMentionAll={false}
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    const saveButton = screen.getByRole("button", { name: /save/i });
    await user.click(saveButton);

    expect(onSave).toHaveBeenCalledWith(
      "@admins",
      [],
      [ApiDropGroupMention.Admins],
      []
    );
    expect(onCancel).not.toHaveBeenCalled();
  });

  it.each([
    ["@all", ApiDropGroupMention.All],
    ["@contributors", ApiDropGroupMention.Contributors],
  ])(
    "does not strip existing %s metadata for non-admin unchanged content",
    async (content, group) => {
      const user = userEvent.setup();
      const onSave = jest.fn();
      const onCancel = jest.fn();
      exportDropMarkdownMock.mockReturnValue(content);
      getMentionedGroupsFromEditorStateMock.mockReturnValue([group]);

      render(
        <EditDropLexical
          {...defaultProps}
          initialContent={content}
          initialGroupMentions={[group]}
          canMentionAll={false}
          onSave={onSave}
          onCancel={onCancel}
        />
      );

      const saveButton = screen.getByRole("button", { name: /save/i });
      await user.click(saveButton);

      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onSave).not.toHaveBeenCalled();
    }
  );

  it("calls onCancel when markdown has not changed", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("Initial content here");

    render(
      <EditDropLexical {...defaultProps} onSave={onSave} onCancel={onCancel} />
    );

    const saveButton = screen.getByRole("button", { name: /save/i });
    await user.click(saveButton);

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("invokes desktop keyboard command handlers", async () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("changed content");

    render(
      <EditDropLexical {...defaultProps} onSave={onSave} onCancel={onCancel} />
    );

    await act(async () => {});

    await act(async () => {
      dispatchKey("ESCAPE");
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    let handled = false;
    await act(async () => {
      handled = dispatchKey("ENTER");
    });
    expect(handled).toBe(true);
    expect(exportDropMarkdownMock).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("lets an IME confirm text without saving the edit", () => {
    render(<EditDropLexical {...defaultProps} />);
    expect(dispatchKey("ENTER", { isComposing: true })).toBe(true);
    expect(expandMentionAliasesMock).not.toHaveBeenCalled();
    expect(defaultProps.onSave).not.toHaveBeenCalled();
  });

  it.each(["x".repeat(25001), "界".repeat(22000)])(
    "blocks over-limit Markdown, including multi-byte text (case %#)",
    async (markdown) => {
      exportDropMarkdownMock.mockReturnValue(markdown);
      render(<EditDropLexical {...defaultProps} />);
      expect(await screen.findByRole("alert")).toBeVisible();
      expect(screen.getByRole("button", { name: /save/i })).toBeDisabled();
      expect(defaultProps.onSave).not.toHaveBeenCalled();
    }
  );

  it("locks editing and cancellation while saving and unlocks on failure", () => {
    const { rerender } = render(<EditDropLexical {...defaultProps} isSaving />);
    expect(editorMock.setEditable).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/saving/i);
    expect(screen.getByRole("button", { name: /cancel/i })).toBeDisabled();
    expect(dispatchKey("ESCAPE")).toBe(true);
    expect(defaultProps.onCancel).not.toHaveBeenCalled();
    rerender(<EditDropLexical {...defaultProps} />);
    expect(editorMock.setEditable).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: /save/i })).toBeEnabled();
  });

  it("does not submit on Enter for mobile devices", async () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    useDeviceInfoMock.mockReturnValue({
      isApp: false,
      isMobileDevice: true,
    });
    exportDropMarkdownMock.mockReturnValue("changed content");

    render(
      <EditDropLexical {...defaultProps} onSave={onSave} onCancel={onCancel} />
    );

    await act(async () => {});

    let handled = false;
    await act(async () => {
      handled = dispatchKey("ENTER");
    });

    expect(handled).toBe(true);
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("disables save while the link restriction matches current markdown", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onCancel = jest.fn();
    exportDropMarkdownMock.mockReturnValue("https://example.com/article");
    mockContainsDisallowedLink.mockReturnValue(true);

    render(
      <EditDropLexical
        {...defaultProps}
        linkRestrictionMessage="Links are not allowed in this wave"
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    const saveButton = screen.getByRole("button", { name: /save/i });

    expect(saveButton).toBeDisabled();
    expect(saveButton).toHaveAttribute(
      "title",
      "Links are not allowed in this wave"
    );

    await user.click(saveButton);

    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("keeps actions visible and removes desktop shortcut copy on mobile web", () => {
    useDeviceInfoMock.mockReturnValue({
      isApp: false,
      isMobileDevice: true,
    });

    render(<EditDropLexical {...defaultProps} />);

    expect(screen.queryByText("enter to")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save/i })).toBeInTheDocument();
  });
});
