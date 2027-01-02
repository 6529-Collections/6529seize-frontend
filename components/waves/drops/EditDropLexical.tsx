"use client";
import "@/i18n/namespaces/wave-stream-controls";
import { formatInteger, formatNumber } from "@/i18n/format";
import {
  ComposerEditor,
  COMPOSER_RICH_TEXT_NODES,
} from "@/components/composer/ComposerEditor";
import { $isCodeNode } from "@lexical/code";
import { EditorEnterKeyPlugin } from "@/components/drops/create/lexical/plugins/enter/EnterKeyPlugin";
import EditablePlugin from "@/components/drops/create/lexical/plugins/EditablePlugin";
import { MaxLengthPlugin } from "@/components/drops/create/lexical/plugins/MaxLengthPlugin";
import { EMOJI_TRANSFORMER } from "@/components/drops/create/lexical/transformers/EmojiTransformer";
import {
  isDropPartWithinLimits,
  getUtf8ByteLength,
  MAX_DROP_PART_UTF8_BYTES,
  MAX_DROP_PART_UTF16_UNITS,
} from "@/helpers/waves/drop-content-limits";
import "@/i18n/namespaces/wave-creation-settings";

import { $convertFromMarkdownString } from "@lexical/markdown";
import type { InitialConfigType } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  COMMAND_PRIORITY_HIGH,
  KEY_ESCAPE_COMMAND,
  type EditorState,
  type LexicalNode,
  type RootNode,
} from "lexical";
import React, {
  useCallback,
  useId,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import ExampleTheme from "@/components/drops/create/lexical/ExampleTheme";
import Button from "@/components/utils/button/Button";
import { HashtagNode } from "@/components/drops/create/lexical/nodes/HashtagNode";
import { WaveMentionNode } from "@/components/drops/create/lexical/nodes/WaveMentionNode";
import {
  $isMentionNode,
  MentionNode,
} from "@/components/drops/create/lexical/nodes/MentionNode";
import { GroupMentionNode } from "@/components/drops/create/lexical/nodes/GroupMentionNode";
import type { NewMentionsPluginHandles } from "@/components/drops/create/lexical/plugins/mentions/MentionsPlugin";
import NewMentionsPlugin from "@/components/drops/create/lexical/plugins/mentions/MentionsPlugin";
import type { NewWaveMentionsPluginHandles } from "@/components/drops/create/lexical/plugins/waves/WaveMentionsPlugin";
import NewWaveMentionsPlugin from "@/components/drops/create/lexical/plugins/waves/WaveMentionsPlugin";
import { HASHTAG_TRANSFORMER } from "@/components/drops/create/lexical/transformers/HastagTransformer";
import { SAFE_MARKDOWN_TRANSFORMERS_WITHOUT_CODE } from "@/components/drops/create/lexical/transformers/markdownTransformers";
import {
  createMentionTransformer,
  MENTION_MATCH_REGEX,
  MENTION_TRANSFORMER,
} from "@/components/drops/create/lexical/transformers/MentionTransformer";
import { GROUP_MENTION_TRANSFORMER } from "@/components/drops/create/lexical/transformers/GroupMentionTransformer";
import { getMentionedGroupsFromEditorState } from "@/components/drops/create/lexical/utils/groupMentionDetection";
import { WAVE_MENTION_TRANSFORMER } from "@/components/drops/create/lexical/transformers/WaveMentionTransformer";
import type { MentionedUser, MentionedWave } from "@/entities/IDrop";
import { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";
import type { ApiDropMentionedUser } from "@/generated/models/ApiDropMentionedUser";
import type { ApiMentionedWave } from "@/generated/models/ApiMentionedWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import "@/i18n/namespaces/wave-thread";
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

const editMarkdownTransformers = (mentionTransformer = MENTION_TRANSFORMER) => [
  ...SAFE_MARKDOWN_TRANSFORMERS_WITHOUT_CODE,
  mentionTransformer,
  GROUP_MENTION_TRANSFORMER,
  HASHTAG_TRANSFORMER,
  WAVE_MENTION_TRANSFORMER,
];

const EDIT_MARKDOWN_TRANSFORMERS = editMarkdownTransformers();

// The emoji plugin resolves known shortcodes on import. Export its inline
// nodes explicitly, without converting unknown shortcodes or link text.
const EDIT_EXPORT_TRANSFORMERS = [
  ...EDIT_MARKDOWN_TRANSFORMERS,
  EMOJI_TRANSFORMER,
];

const EDIT_MARKDOWN_SHORTCUT_TRANSFORMERS = EDIT_MARKDOWN_TRANSFORMERS.filter(
  (transformer) => transformer !== GROUP_MENTION_TRANSFORMER
);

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
  mentionedProfileIdsByHandle,
}: {
  initialContent: string;
  mentionedProfileIdsByHandle: ReadonlyMap<string, string>;
}) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    editor.update(() => {
      const normalizedContent = normalizeDropMarkdown(initialContent);
      $convertFromMarkdownString(
        normalizedContent,
        editMarkdownTransformers(
          createMentionTransformer(mentionedProfileIdsByHandle)
        )
      );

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
          return MENTION_MATCH_REGEX.test(text) || /#\[[^\]]+\]/.test(text);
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
    });
  }, [editor, initialContent, mentionedProfileIdsByHandle]);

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

function EscapePlugin({
  onCancel,
  isSaving,
}: {
  readonly onCancel: () => void;
  readonly isSaving: boolean;
}) {
  const [editor] = useLexicalComposerContext();
  useEffect(
    () =>
      editor.registerCommand(
        KEY_ESCAPE_COMMAND,
        () => {
          if (!isSaving) onCancel();
          return true;
        },
        COMMAND_PRIORITY_HIGH
      ),
    [editor, isSaving, onCancel]
  );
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
  const editorStateRef = useRef<EditorState | null>(null);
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
  const hasInitialAdminOnlyGroupMention = initialGroupMentions.some(
    isAdminOnlyGroupMention
  );
  const canResolveAdminOnlyGroupMentions =
    canMentionAll || hasInitialAdminOnlyGroupMention;
  // A refreshed mentions array must not re-import the post over an unsaved edit.
  const [initialMentionProfileIdsByHandle] = useState(
    () =>
      new Map(
        initialMentions.map((mention) => [
          mention.handle_in_content.toLowerCase(),
          mention.mentioned_profile_id,
        ])
      )
  );
  const initialConfig: InitialConfigType = {
    namespace: "EditDropLexical",
    theme: ExampleTheme,
    onError: (error: Error) => {
      console.error(error);
    },
    nodes: [
      ...COMPOSER_RICH_TEXT_NODES,
      MentionNode,
      GroupMentionNode,
      HashtagNode,
      WaveMentionNode,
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

    return removeBlankLinePlaceholders(
      exportDropMarkdown(editorState, EDIT_EXPORT_TRANSFORMERS)
    );
  }, [editorState, normalizedInitialContent]);
  const isSaveBlockedByLinks =
    !!linkRestrictionMessage && containsDisallowedLink(currentMarkdown);

  const limitId = useId();
  const contentForSave = useMemo(
    () => normalizeTypedEmojiShortcuts(currentMarkdown),
    [currentMarkdown]
  );
  const tooLong = !isDropPartWithinLimits(contentForSave);
  const isSaveBlocked = isSaveBlockedByLinks || tooLong;
  const canSubmitWithEnter = useCallback(
    () =>
      !mentionsRef.current?.isMentionsOpen() &&
      !waveMentionsRef.current?.isWaveMentionsOpen(),
    []
  );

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
    if (saveInProgressRef.current || isSaving || isSaveBlocked) return;
    saveInProgressRef.current = true;
    try {
      const expansion = await mentionsRef.current?.expandMentionAliases();
      if (expansion && !expansion.completed) return;
      const latestEditorState =
        expansion?.editorState ?? editorStateRef.current ?? editorState;
      if (!latestEditorState) return;

      const sanitizedMarkdown = removeBlankLinePlaceholders(
        exportDropMarkdown(latestEditorState, EDIT_EXPORT_TRANSFORMERS)
      );
      const sanitizedMentionedGroups = getMentionedGroupsFromEditorState(
        latestEditorState,
        canResolveAdminOnlyGroupMentions
      );
      const currentMentionedUsers = getMentionedUsersFromEditorState(
        latestEditorState,
        mentionedUsersRef.current
      );
      mentionedUsersRef.current = currentMentionedUsers;

      if (
        sanitizedMarkdown.trim() === normalizedInitialContent.trim() &&
        areMentionedGroupsEqual(
          sanitizedMentionedGroups,
          initialGroupMentions
        ) &&
        areMentionedUsersEqual(currentMentionedUsers, initialMentions)
      ) {
        onCancel();
        return;
      }

      const content = normalizeTypedEmojiShortcuts(sanitizedMarkdown);
      if (
        !isDropPartWithinLimits(content) ||
        (linkRestrictionMessage && containsDisallowedLink(content))
      )
        return;
      onSave(
        content,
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
    isSaveBlocked,
    linkRestrictionMessage,
    onSave,
    normalizedInitialContent,
    onCancel,
  ]);

  return (
    <div className="tw-w-full" data-editor-mode="true">
      <ComposerEditor
        initialConfig={initialConfig}
        ariaLabel={t(locale, "waves.dropEditor.label")}
        placeholder={t(locale, "waves.dropEditor.placeholder")}
        inlineEdit
        transformers={EDIT_MARKDOWN_SHORTCUT_TRANSFORMERS}
        onEditorState={handleEditorChange}
        picker={isSaving ? null : <CreateDropEmojiPicker top="tw-top-1" />}
        inputProps={{
          className:
            "tw-min-h-[40px] tw-w-full tw-resize-none tw-overflow-y-auto tw-overflow-x-hidden tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-800 tw-py-2.5 tw-pl-3 tw-pr-10 tw-text-sm tw-text-iron-100 tw-outline-none tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 focus:tw-border-primary-400 desktop-hover:hover:tw-scrollbar-thumb-iron-300",
          "aria-invalid": tooLong || undefined,
          ariaDescribedBy: tooLong ? limitId : undefined,
          style: {
            fontFamily: "inherit",
            lineHeight: "1.4",
            userSelect: "text",
            WebkitUserSelect: "text",
            WebkitTouchCallout: "default",
          },
        }}
      >
        <EditablePlugin editable={!isSaving} />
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
        <InitialContentPlugin
          initialContent={editorInitialContent}
          mentionedProfileIdsByHandle={initialMentionProfileIdsByHandle}
        />
        <FocusPlugin isApp={isApp} />
        {/* Import the complete original before applying the typing limit. */}
        {editorState && (
          <MaxLengthPlugin maxLength={MAX_DROP_PART_UTF16_UNITS} />
        )}
        <EscapePlugin onCancel={onCancel} isSaving={isSaving} />
        <EditorEnterKeyPlugin
          handleSubmit={handleSave}
          disabled={isSaving}
          canSubmitWithEnter={canSubmitWithEnter}
          isMobileOrApp={isMobileOrApp}
        />
      </ComposerEditor>
      {tooLong && (
        <p role="alert" id={limitId} className="tw-text-xs tw-text-red">
          {contentForSave.length > MAX_DROP_PART_UTF16_UNITS ? (
            t(locale, "waveStreamControls.remaining.metadataOverLimit", {
              length: formatInteger(locale, contentForSave.length),
              limit: formatInteger(locale, MAX_DROP_PART_UTF16_UNITS),
              excess: formatInteger(
                locale,
                contentForSave.length - MAX_DROP_PART_UTF16_UNITS
              ),
            })
          ) : (
            <>
              {t(locale, "waveStreamControls.submissionLimitShort")}{" "}
              <bdi>
                {formatNumber(locale, getUtf8ByteLength(contentForSave), {
                  style: "unit",
                  unit: "byte",
                })}{" "}
                /{" "}
                {formatNumber(locale, MAX_DROP_PART_UTF8_BYTES, {
                  style: "unit",
                  unit: "byte",
                })}
              </bdi>
            </>
          )}
        </p>
      )}

      <output aria-live="polite" aria-atomic="true" className="tw-sr-only">
        {isSaving ? t(locale, "common.saving") : null}
      </output>
      {!isApp && (
        <div className="tw-mt-1 tw-flex tw-items-center tw-text-xs tw-text-iron-400">
          {shortcut(
            "waveStreamControls.remaining.escapeTo",
            <button
              key="cancel"
              type="button"
              onClick={onCancel}
              disabled={isSaving}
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
              disabled={isSaveBlocked || isSaving}
              title={isSaveBlockedByLinks ? linkRestrictionMessage : undefined}
              className={`tw-rounded-md tw-border-0 tw-bg-transparent tw-px-[3px] tw-font-medium tw-text-primary-400 tw-transition focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 ${
                isSaveBlocked || isSaving
                  ? "tw-cursor-not-allowed tw-opacity-50"
                  : "tw-cursor-pointer desktop-hover:hover:tw-underline"
              }`}
            >
              {isSaving
                ? t(locale, "common.saving")
                : t(locale, "waveCreationSettings.saveAction")}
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
              disabled={isSaving || isSaveBlocked}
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
