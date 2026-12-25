"use client";
import "@/i18n/namespaces/wave-stream-controls";
import "@/i18n/namespaces/wave-creation-settings";

import {
  $convertFromMarkdownString,
  type TextMatchTransformer,
  type Transformer,
} from "@lexical/markdown";
import type { InitialConfigType } from "@lexical/react/LexicalComposer";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import LexicalErrorBoundary from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { MarkdownShortcutPlugin } from "@/components/drops/create/lexical/plugins/MarkdownShortcutPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  COMMAND_PRIORITY_HIGH,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  type EditorState,
  type LexicalEditor,
  type LexicalNode,
  type RootNode,
} from "lexical";
import React, {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";

import { $isCodeNode, CodeHighlightNode, CodeNode } from "@lexical/code";
import { AutoLinkNode, LinkNode } from "@lexical/link";
import { ListItemNode, ListNode } from "@lexical/list";
import { HorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { HeadingNode, QuoteNode } from "@lexical/rich-text";

import ExampleTheme from "@/components/drops/create/lexical/ExampleTheme";
import Button from "@/components/utils/button/Button";
import { EmojiNode } from "@/components/drops/create/lexical/nodes/EmojiNode";
import { HashtagNode } from "@/components/drops/create/lexical/nodes/HashtagNode";
import { WaveMentionNode } from "@/components/drops/create/lexical/nodes/WaveMentionNode";
import {
  $isMentionNode,
  MentionNode,
} from "@/components/drops/create/lexical/nodes/MentionNode";
import { GroupMentionNode } from "@/components/drops/create/lexical/nodes/GroupMentionNode";
import EmojiPlugin from "@/components/drops/create/lexical/plugins/emoji/EmojiPlugin";
import type { NewMentionsPluginHandles } from "@/components/drops/create/lexical/plugins/mentions/MentionsPlugin";
import NewMentionsPlugin from "@/components/drops/create/lexical/plugins/mentions/MentionsPlugin";
import type { NewWaveMentionsPluginHandles } from "@/components/drops/create/lexical/plugins/waves/WaveMentionsPlugin";
import NewWaveMentionsPlugin from "@/components/drops/create/lexical/plugins/waves/WaveMentionsPlugin";
import PlainTextPastePlugin from "@/components/drops/create/lexical/plugins/PlainTextPastePlugin";
import { HASHTAG_TRANSFORMER } from "@/components/drops/create/lexical/transformers/HastagTransformer";
import { SAFE_MARKDOWN_TRANSFORMERS_WITHOUT_CODE } from "@/components/drops/create/lexical/transformers/markdownTransformers";
import { MENTION_TRANSFORMER } from "@/components/drops/create/lexical/transformers/MentionTransformer";
import { GROUP_MENTION_TRANSFORMER } from "@/components/drops/create/lexical/transformers/GroupMentionTransformer";
import { getMentionedGroupsFromEditorState } from "@/components/drops/create/lexical/utils/groupMentionDetection";
import { WAVE_MENTION_TRANSFORMER } from "@/components/drops/create/lexical/transformers/WaveMentionTransformer";
import { EMOJI_TRANSFORMER } from "@/components/drops/create/lexical/transformers/EmojiTransformer";
import { useEmoji } from "@/contexts/EmojiContext";
import type { MentionedUser, MentionedWave } from "@/entities/IDrop";
import { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";
import type { ApiDropMentionedUser } from "@/generated/models/ApiDropMentionedUser";
import type { ApiMentionedWave } from "@/generated/models/ApiMentionedWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { t, tRich } from "@/i18n/messages";
import CreateDropEmojiPicker from "../CreateDropEmojiPicker";
import {
  addBlankLinePlaceholders,
  removeBlankLinePlaceholders,
} from "./blankLinePlaceholders";
import {
  exportDropMarkdown,
  normalizeDropMarkdown,
} from "./normalizeDropMarkdown";
import {
  areMentionedGroupsEqual,
  isAdminOnlyGroupMention,
} from "@/helpers/waves/drop-group-mentions";
import { normalizeTypedEmojiShortcuts } from "@/helpers/waves/typed-emoji-shortcuts";
import { containsDisallowedLink } from "@/components/drops/view/part/dropPartMarkdown/linkPreviewDetection";
import RootBlockGuardPlugin from "@/components/drops/create/lexical/plugins/RootBlockGuardPlugin";
import { $selectEndOfRootBlock } from "@/components/drops/create/lexical/utils/rootContent";
import { processSplitMentions } from "./editDropMentionReconstruction";

export interface EditDropLexicalProps {
  readonly initialContent: string;
  readonly initialMentions: ApiDropMentionedUser[];
  readonly initialGroupMentions: ApiDropGroupMention[];
  readonly initialWaveMentions: ApiMentionedWave[];
  readonly canMentionAll: boolean;
  readonly waveId: string | null;
  readonly isSaving: boolean;
  readonly linkRestrictionMessage?: string | null | undefined;
  readonly onSave: (
    content: string,
    mentions: ApiDropMentionedUser[],
    mentionedGroups: ApiDropGroupMention[],
    mentionedWaves: ApiMentionedWave[]
  ) => void;
  readonly onCancel: () => void;
}

const MAX_MENTION_RECONSTRUCTION_PASSES = 20;

const EDIT_MARKDOWN_TRANSFORMERS = [
  ...SAFE_MARKDOWN_TRANSFORMERS_WITHOUT_CODE,
  MENTION_TRANSFORMER,
  GROUP_MENTION_TRANSFORMER,
  HASHTAG_TRANSFORMER,
  WAVE_MENTION_TRANSFORMER,
  EMOJI_TRANSFORMER,
];

const EDIT_MARKDOWN_SHORTCUT_TRANSFORMERS = EDIT_MARKDOWN_TRANSFORMERS.filter(
  (transformer) => transformer !== GROUP_MENTION_TRANSFORMER
);

/**
 * The import list for a drop opened once both emoji catalogs have loaded:
 * a code becomes an emoji only if a catalog has it, as EmojiPlugin decides.
 * Any other code, such as ":30:" in "10:30:45", stays text, so it saves as
 * written, in bold or italics too.
 */
const getKnownEmojiImportTransformers = (
  isKnownEmoji: (emojiId: string) => boolean
): Transformer[] => {
  const knownEmojiTransformer: TextMatchTransformer = {
    ...EMOJI_TRANSFORMER,
    replace: (textNode, match) => {
      if (isKnownEmoji(match[1] ?? "")) {
        EMOJI_TRANSFORMER.replace(textNode, match);
      }
    },
  };
  return EDIT_MARKDOWN_TRANSFORMERS.map((transformer) =>
    transformer === EMOJI_TRANSFORMER ? knownEmojiTransformer : transformer
  );
};

const MAX_SETTLE_PASSES = 10;

// The markdown Save sends for an editor state.
const exportEditorMarkdown = (editorState: EditorState) =>
  removeBlankLinePlaceholders(
    exportDropMarkdown(editorState, EDIT_MARKDOWN_TRANSFORMERS)
  );

/**
 * Commits, now, the updates the last commit set off, and returns the
 * editor's markdown. A commit's listeners can queue updates, such as
 * EmojiPlugin turning a known code left as text into an emoji with a space
 * after it. A discrete update commits whatever is pending with it, and one
 * that leaves the editor state as it was had nothing pending. Call it
 * outside React effects: a discrete commit renders the editor's decorators
 * with flushSync, which React refuses while it runs effects.
 */
const settleEditorMarkdown = (editor: LexicalEditor): string => {
  for (let pass = 0; pass < MAX_SETTLE_PASSES; pass += 1) {
    const before = editor.getEditorState();
    editor.update(() => undefined, { discrete: true });
    if (editor.getEditorState() === before) {
      break;
    }
  }
  return exportEditorMarkdown(editor.getEditorState());
};

const areMentionedUsersEqual = (
  left: ApiDropMentionedUser[],
  right: ApiDropMentionedUser[]
) => {
  const toComparable = (mentions: ApiDropMentionedUser[]) =>
    mentions
      .map(
        (mention) =>
          `${mention.mentioned_profile_id}:${mention.handle_in_content.toLowerCase()}`
      )
      .sort();
  return (
    JSON.stringify(toComparable(left)) === JSON.stringify(toComparable(right))
  );
};

const getMentionedUsersFromEditorState = (
  editorState: EditorState,
  candidates: ApiDropMentionedUser[]
): ApiDropMentionedUser[] =>
  editorState.read(() => {
    const handlesByProfileId = new Map<string, string>();
    const legacyHandles = new Set<string>();
    for (const node of $getRoot().getAllTextNodes().filter($isMentionNode)) {
      const handle = node.getTextContent().replace(/^@/, "");
      const profileId = node.getMentionedProfileId();
      if (profileId) {
        handlesByProfileId.set(profileId, handle);
      } else {
        legacyHandles.add(handle.toLowerCase());
      }
    }
    return candidates.flatMap((mention) => {
      const currentHandle = handlesByProfileId.get(
        mention.mentioned_profile_id
      );
      if (currentHandle) {
        return [{ ...mention, handle_in_content: currentHandle }];
      }
      return legacyHandles.has(mention.handle_in_content.toLowerCase())
        ? [mention]
        : [];
    });
  });

const convertCodeNodesToFences = (root: RootNode) => {
  const stack: LexicalNode[] = [...root.getChildren()];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;

    if ($isCodeNode(node)) {
      const language = node.getLanguage() ?? "";
      const safeLanguage = language.trim().replaceAll(/[`\n\r]/g, "");
      const codeText = node.getTextContent();
      const normalizedCode = codeText.endsWith("\n")
        ? codeText
        : `${codeText}\n`;
      const maxExistingFence = (codeText.match(/`+/g) ?? []).reduce(
        (max, match) => Math.max(max, match.length),
        0
      );
      const fenceLength = Math.max(3, maxExistingFence + 1);
      const fence = "`".repeat(fenceLength);
      const openFence = safeLanguage ? `${fence}${safeLanguage}` : fence;
      const fencedMarkdown = `${openFence}\n${normalizedCode}${fence}`;

      const paragraph = $createParagraphNode();
      paragraph.append($createTextNode(fencedMarkdown));
      node.replace(paragraph);

      continue;
    }

    if ($isElementNode(node)) {
      stack.push(...node.getChildren());
    }
  }
};

function InitialContentPlugin({
  initialContent,
  transformers,
  mentionedProfileIdsByHandle,
  isKnownEmoji,
  getLoadedMarkdown,
  setLoadedMarkdown,
}: {
  initialContent: string;
  transformers: Transformer[];
  mentionedProfileIdsByHandle: ReadonlyMap<string, string>;
  // Changes whenever the emoji catalog does.
  isKnownEmoji: (emojiId: string) => boolean;
  getLoadedMarkdown: () => string | null;
  setLoadedMarkdown: (markdown: string | null) => void;
}) {
  const [editor] = useLexicalComposerContext();
  // The import uses the transformers of the moment the drop loads. They
  // change when the emoji catalog arrives, which must not load the drop
  // again over the user's changes.
  const getTransformers = useEffectEvent(() => transformers);

  useEffect(() => {
    const importTransformers = getTransformers();
    const $loadDrop = () => {
      const normalizedContent = normalizeDropMarkdown(initialContent);
      $convertFromMarkdownString(normalizedContent, importTransformers);

      const root = $getRoot();
      convertCodeNodesToFences(root);

      let needsAnotherPass = true;
      let passCount = 0;
      while (
        needsAnotherPass &&
        passCount < MAX_MENTION_RECONSTRUCTION_PASSES
      ) {
        const textNodes = root.getAllTextNodes();

        const hasUnprocessedMentions = textNodes.some((node) => {
          const text = node.getTextContent();
          return /@\[\w+\]/.test(text) || /#\[[^\]]+\]/.test(text);
        });

        if (hasUnprocessedMentions) {
          break;
        }

        needsAnotherPass = processSplitMentions(
          textNodes,
          mentionedProfileIdsByHandle
        );
        passCount += 1;
      }

      if (needsAnotherPass && passCount >= MAX_MENTION_RECONSTRUCTION_PASSES) {
        console.warn(
          "Mention reconstruction reached max passes without converging"
        );
      }

      $selectEndOfRootBlock(root);
    };

    // Save's no-change baseline: the editor's own markdown once the load,
    // and every update its commit set off, have committed. The load
    // commits in a microtask. This callback runs in that commit and queues
    // the settling for right after it, in the same task, so no input of
    // the user's can come first. Until then, or if the load never commits,
    // Save compares with the drop text.
    setLoadedMarkdown(null);
    editor.update($loadDrop, {
      onUpdate: () => {
        queueMicrotask(() => {
          setLoadedMarkdown(settleEditorMarkdown(editor));
        });
      },
    });
  }, [editor, initialContent, mentionedProfileIdsByHandle, setLoadedMarkdown]);

  // EmojiPlugin, rendered before this plugin, converts codes again when the
  // emoji catalog changes: its effect has already run and queued that
  // update, which commits in a microtask. If the drop is still as loaded,
  // the baseline is taken again after it. Once the user has changed the
  // drop, the baseline stays.
  useEffect(() => {
    const loadedMarkdown = getLoadedMarkdown();
    if (
      loadedMarkdown === null ||
      exportEditorMarkdown(editor.getEditorState()) !== loadedMarkdown
    ) {
      return;
    }
    queueMicrotask(() => {
      setLoadedMarkdown(settleEditorMarkdown(editor));
    });
  }, [editor, getLoadedMarkdown, isKnownEmoji, setLoadedMarkdown]);

  return null;
}

function FocusPlugin({ isApp }: { isApp: boolean }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const focusEditor = () => {
      editor.focus();
      requestAnimationFrame(() => {
        const contentEditable = editor.getRootElement();
        if (contentEditable && document.activeElement !== contentEditable) {
          contentEditable.focus();
          contentEditable.click();
        }
      });
    };

    if (isApp) {
      const timeouts = [
        setTimeout(focusEditor, 100),
        setTimeout(focusEditor, 350),
        setTimeout(focusEditor, 600),
      ];

      return () => timeouts.forEach(clearTimeout);
    } else {
      focusEditor();
    }
    return;
  }, [editor, isApp]);

  return null;
}

function KeyboardPlugin({
  onSave,
  onCancel,
  isSaving,
  isSaveBlocked,
  isMobileOrApp,
  mentionsRef,
  waveMentionsRef,
}: {
  onSave: () => void;
  onCancel: () => void;
  isSaving: boolean;
  isSaveBlocked: boolean;
  isMobileOrApp: boolean;
  mentionsRef: React.RefObject<NewMentionsPluginHandles | null>;
  waveMentionsRef: React.RefObject<NewWaveMentionsPluginHandles | null>;
}) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const removeEscapeListener = editor.registerCommand(
      KEY_ESCAPE_COMMAND,
      () => {
        onCancel();
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    const removeEnterListener = editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        if (
          mentionsRef.current?.isMentionsOpen() ||
          waveMentionsRef.current?.isWaveMentionsOpen()
        ) {
          return false;
        }

        if (isMobileOrApp) {
          return true;
        }

        if (event?.shiftKey) {
          return false;
        }

        if (!isSaving && !isSaveBlocked) {
          onSave();
        }
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );

    return () => {
      removeEscapeListener();
      removeEnterListener();
    };
  }, [
    editor,
    onSave,
    onCancel,
    isSaving,
    isSaveBlocked,
    isMobileOrApp,
    mentionsRef,
    waveMentionsRef,
  ]);

  return null;
}

const EditDropLexical: React.FC<EditDropLexicalProps> = ({
  initialContent,
  initialMentions,
  initialGroupMentions,
  initialWaveMentions,
  canMentionAll,
  waveId,
  isSaving,
  linkRestrictionMessage = null,
  onSave,
  onCancel,
}) => {
  const [editorState, setEditorState] = useState<EditorState | null>(null);
  const mentionedUsersRef = useRef<ApiDropMentionedUser[]>(initialMentions);
  const [mentionedWaves, setMentionedWaves] =
    useState<ApiMentionedWave[]>(initialWaveMentions);
  const editorRef = useRef<HTMLDivElement>(null);
  const editorStateRef = useRef<EditorState | null>(null);
  const loadedMarkdownRef = useRef<string | null>(null);
  // InitialContentPlugin reads and sets Save's no-change baseline through
  // these two functions.
  const getLoadedMarkdown = useCallback(() => loadedMarkdownRef.current, []);
  const setLoadedMarkdown = useCallback((markdown: string | null) => {
    loadedMarkdownRef.current = markdown;
  }, []);
  const mentionsRef = useRef<NewMentionsPluginHandles>(null);
  const saveInProgressRef = useRef(false);
  const waveMentionsRef = useRef<NewWaveMentionsPluginHandles>(null);
  const { isApp, isMobileDevice } = useDeviceInfo();
  const locale = useBrowserLocale();
  const isMobileOrApp = isMobileDevice || isApp;
  const shortcut = (
    key:
      | "waveStreamControls.remaining.escapeTo"
      | "waveStreamControls.remaining.enterTo",
    action: React.ReactElement
  ) =>
    isMobileDevice ? action : tRich<React.ReactNode>(locale, key, { action });
  const normalizedInitialContent = useMemo(
    () => normalizeDropMarkdown(initialContent),
    [initialContent]
  );
  const editorInitialContent = useMemo(
    () => addBlankLinePlaceholders(normalizedInitialContent),
    [normalizedInitialContent]
  );
  const { emojiMap, emojiData, findCustomEmoji, findNativeEmoji } = useEmoji();
  const isKnownEmoji = useCallback(
    (emojiId: string) =>
      findCustomEmoji(emojiId) !== null || findNativeEmoji(emojiId) !== null,
    [findCustomEmoji, findNativeEmoji]
  );
  // Both catalogs have loaded. Until then, or after a failed load, the
  // custom list has no category and the native data no emojis. An empty
  // custom list still makes one category.
  const isEmojiCatalogLoaded =
    emojiMap.length > 0 && emojiData?.emojis !== undefined;
  // Before that, every code loads as an emoji node, which saves as written
  // in plain text.
  const importTransformers = useMemo(
    () =>
      isEmojiCatalogLoaded
        ? getKnownEmojiImportTransformers(isKnownEmoji)
        : EDIT_MARKDOWN_TRANSFORMERS,
    [isEmojiCatalogLoaded, isKnownEmoji]
  );
  const hasInitialAdminOnlyGroupMention = initialGroupMentions.some(
    isAdminOnlyGroupMention
  );
  const canResolveAdminOnlyGroupMentions =
    canMentionAll || hasInitialAdminOnlyGroupMention;
  const initialMentionProfileIdsByHandle = useMemo(
    () =>
      new Map(
        initialMentions.map((mention) => [
          mention.handle_in_content.toLowerCase(),
          mention.mentioned_profile_id,
        ])
      ),
    [initialMentions]
  );
  const initialConfig: InitialConfigType = {
    namespace: "EditDropLexical",
    theme: ExampleTheme,
    onError: (error: Error) => {
      console.error(error);
    },
    nodes: [
      HeadingNode,
      ListNode,
      ListItemNode,
      QuoteNode,
      CodeNode,
      CodeHighlightNode,
      HorizontalRuleNode,
      AutoLinkNode,
      LinkNode,
      MentionNode,
      GroupMentionNode,
      HashtagNode,
      WaveMentionNode,
      EmojiNode,
    ],
  };

  const handleEditorChange = useCallback((editorState: EditorState) => {
    editorStateRef.current = editorState;
    setEditorState(editorState);
  }, []);

  const currentMarkdown = useMemo(() => {
    if (!editorState) {
      return normalizedInitialContent;
    }

    return exportEditorMarkdown(editorState);
  }, [editorState, normalizedInitialContent]);
  const isSaveBlockedByLinks =
    !!linkRestrictionMessage && containsDisallowedLink(currentMarkdown);

  const handleMentionSelect = useCallback(
    (user: Omit<MentionedUser, "current_handle">) => {
      const newMention: ApiDropMentionedUser = {
        mentioned_profile_id: user.mentioned_profile_id,
        handle_in_content: user.handle_in_content,
      };

      if (
        mentionedUsersRef.current.some(
          (mention) =>
            mention.mentioned_profile_id === newMention.mentioned_profile_id
        )
      ) {
        return;
      }
      const next = [...mentionedUsersRef.current, newMention];
      mentionedUsersRef.current = next;
    },
    []
  );

  const handleWaveMentionSelect = useCallback((wave: MentionedWave) => {
    const newMention: ApiMentionedWave = {
      wave_id: wave.wave_id,
      wave_name_in_content: wave.wave_name_in_content,
    };

    setMentionedWaves((prev) => {
      if (prev.some((m) => m.wave_id === newMention.wave_id)) {
        return prev;
      }
      return [...prev, newMention];
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (saveInProgressRef.current || isSaving || isSaveBlockedByLinks) return;
    saveInProgressRef.current = true;
    try {
      const expansion = await mentionsRef.current?.expandMentionAliases();
      if (expansion && !expansion.completed) return;
      const latestEditorState =
        expansion?.editorState ?? editorStateRef.current ?? editorState;
      if (!latestEditorState) return;

      const sanitizedMarkdown = exportEditorMarkdown(latestEditorState);
      const sanitizedMentionedGroups = getMentionedGroupsFromEditorState(
        latestEditorState,
        canResolveAdminOnlyGroupMentions
      );
      const currentMentionedUsers = getMentionedUsersFromEditorState(
        latestEditorState,
        mentionedUsersRef.current
      );
      mentionedUsersRef.current = currentMentionedUsers;

      // Formatting around an emoji, or a code block, can export otherwise
      // than the drop text with no change by the user, so the editor's own
      // markdown as loaded is the baseline.
      const loadedMarkdown =
        loadedMarkdownRef.current ?? normalizedInitialContent;
      if (
        sanitizedMarkdown.trim() === loadedMarkdown.trim() &&
        areMentionedGroupsEqual(
          sanitizedMentionedGroups,
          initialGroupMentions
        ) &&
        areMentionedUsersEqual(currentMentionedUsers, initialMentions)
      ) {
        onCancel();
        return;
      }

      onSave(
        normalizeTypedEmojiShortcuts(sanitizedMarkdown),
        currentMentionedUsers,
        sanitizedMentionedGroups,
        mentionedWaves
      );
    } finally {
      saveInProgressRef.current = false;
    }
  }, [
    editorState,
    mentionedWaves,
    canResolveAdminOnlyGroupMentions,
    initialGroupMentions,
    initialMentions,
    isSaving,
    isSaveBlockedByLinks,
    onSave,
    normalizedInitialContent,
    onCancel,
  ]);

  return (
    <div className="tw-w-full" data-editor-mode="true">
      <LexicalComposer initialConfig={initialConfig}>
        <div ref={editorRef} className="tw-relative">
          <RichTextPlugin
            contentEditable={
              <div className="tw-relative">
                <ContentEditable
                  ariaLabel={t(locale, "waves.dropEditor.label")}
                  className="tw-min-h-[40px] tw-w-full tw-resize-none tw-overflow-y-auto tw-overflow-x-hidden tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-800 tw-py-2.5 tw-pl-3 tw-pr-10 tw-text-sm tw-text-iron-100 tw-outline-none tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 focus:tw-border-primary-400 desktop-hover:hover:tw-scrollbar-thumb-iron-300"
                  style={{
                    fontFamily: "inherit",
                    lineHeight: "1.4",
                    userSelect: "text",
                    WebkitUserSelect: "text",
                    WebkitTouchCallout: "default",
                  }}
                />
                <CreateDropEmojiPicker top="tw-top-1" />
              </div>
            }
            placeholder={
              <div className="tw-pointer-events-none tw-absolute tw-left-3 tw-top-2 tw-text-sm tw-text-iron-500">
                {t(locale, "waves.dropEditor.placeholder")}
              </div>
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
          <OnChangePlugin onChange={handleEditorChange} />
          <HistoryPlugin />
          <PlainTextPastePlugin />
          <MarkdownShortcutPlugin
            transformers={EDIT_MARKDOWN_SHORTCUT_TRANSFORMERS}
          />
          <ListPlugin />
          <LinkPlugin />
          <NewMentionsPlugin
            ref={mentionsRef}
            waveId={waveId}
            onSelect={handleMentionSelect}
            canMentionAll={canMentionAll}
          />
          <NewWaveMentionsPlugin
            ref={waveMentionsRef}
            onSelect={handleWaveMentionSelect}
          />
          <EmojiPlugin />
          <RootBlockGuardPlugin />
          <InitialContentPlugin
            initialContent={editorInitialContent}
            transformers={importTransformers}
            mentionedProfileIdsByHandle={initialMentionProfileIdsByHandle}
            isKnownEmoji={isKnownEmoji}
            getLoadedMarkdown={getLoadedMarkdown}
            setLoadedMarkdown={setLoadedMarkdown}
          />
          <FocusPlugin isApp={isApp} />
          <KeyboardPlugin
            onSave={handleSave}
            onCancel={onCancel}
            isSaving={isSaving}
            isSaveBlocked={isSaveBlockedByLinks}
            isMobileOrApp={isMobileOrApp}
            mentionsRef={mentionsRef}
            waveMentionsRef={waveMentionsRef}
          />
        </div>
      </LexicalComposer>

      {!isApp && (
        <div className="tw-mt-1 tw-flex tw-items-center tw-text-xs tw-text-iron-400">
          {shortcut(
            "waveStreamControls.remaining.escapeTo",
            <button
              key="cancel"
              type="button"
              onClick={onCancel}
              className="tw-cursor-pointer tw-rounded-md tw-border-0 tw-bg-transparent tw-px-[3px] tw-font-medium tw-text-primary-400 tw-transition focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 desktop-hover:hover:tw-underline"
            >
              {t(locale, "waveCreationSettings.cancelAction")}
            </button>
          )}
          {" • "}
          {shortcut(
            "waveStreamControls.remaining.enterTo",
            <button
              key="save"
              type="button"
              onClick={handleSave}
              disabled={isSaveBlockedByLinks || isSaving}
              title={isSaveBlockedByLinks ? linkRestrictionMessage : undefined}
              className={`tw-rounded-md tw-border-0 tw-bg-transparent tw-px-[3px] tw-font-medium tw-text-primary-400 tw-transition focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 ${
                isSaveBlockedByLinks || isSaving
                  ? "tw-cursor-not-allowed tw-opacity-50"
                  : "tw-cursor-pointer desktop-hover:hover:tw-underline"
              }`}
            >
              {t(locale, "waveCreationSettings.saveAction")}
            </button>
          )}
        </div>
      )}

      {isApp && (
        <div className="tw-mb-2 tw-mt-3">
          <div className="tw-flex tw-gap-x-2">
            <Button
              onClick={onCancel}
              disabled={isSaving}
              variant="secondary"
              size="sm"
            >
              {t(locale, "common.cancel")}
            </Button>
            <Button
              onClick={handleSave}
              disabled={isSaving || isSaveBlockedByLinks}
              title={isSaveBlockedByLinks ? linkRestrictionMessage : undefined}
              variant="action"
              size="sm"
            >
              {isSaving ? t(locale, "common.saving") : t(locale, "common.save")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default EditDropLexical;
