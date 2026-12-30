"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { InitialConfigType } from "@lexical/react/LexicalComposer";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { $convertFromMarkdownString } from "@lexical/markdown";
import { CreateDropDraftContext } from "../CreateDropDraftContext";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import type { EditorState } from "lexical";
import { MentionNode } from "../lexical/nodes/MentionNode";
import { HashtagNode } from "../lexical/nodes/HashtagNode";
import { WaveMentionNode } from "../lexical/nodes/WaveMentionNode";
import ExampleTheme from "../lexical/ExampleTheme";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import LexicalErrorBoundary from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import type { NewMentionsPluginHandles } from "../lexical/plugins/mentions/MentionsPlugin";
import NewMentionsPlugin from "../lexical/plugins/mentions/MentionsPlugin";
import type { NewHastagsPluginHandles } from "../lexical/plugins/hashtags/HashtagsPlugin";
import NewHashtagsPlugin from "../lexical/plugins/hashtags/HashtagsPlugin";
import type { NewWaveMentionsPluginHandles } from "../lexical/plugins/waves/WaveMentionsPlugin";
import NewWaveMentionsPlugin from "../lexical/plugins/waves/WaveMentionsPlugin";
import type {
  CreateDropConfig,
  MentionedUser,
  MentionedWave,
  ReferencedNft,
} from "@/entities/IDrop";
import { MaxLengthPlugin } from "../lexical/plugins/MaxLengthPlugin";
import { MAX_DROP_PART_UTF16_UNITS } from "@/helpers/waves/drop-content-limits";
import ToggleViewButtonPlugin from "../lexical/plugins/ToggleViewButtonPlugin";
import { MarkdownShortcutPlugin } from "@/components/drops/create/lexical/plugins/MarkdownShortcutPlugin";

import { TabIndentationPlugin } from "@lexical/react/LexicalTabIndentationPlugin";
import { ListNode, ListItemNode } from "@lexical/list";
import { HeadingNode, QuoteNode } from "@lexical/rich-text";
import { HorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { TableCellNode, TableNode, TableRowNode } from "@lexical/table";
import { CodeHighlightNode, CodeNode } from "@lexical/code";
import { AutoLinkNode, LinkNode } from "@lexical/link";
import { CreateDropType, CreateDropViewType } from "../types";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import type { ClearEditorPluginHandles } from "../lexical/plugins/ClearEditorPlugin";
import ClearEditorPlugin from "../lexical/plugins/ClearEditorPlugin";
import {
  forwardRef,
  useContext,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { MENTION_TRANSFORMER } from "../lexical/transformers/MentionTransformer";
import { HASHTAG_TRANSFORMER } from "../lexical/transformers/HastagTransformer";
import { WAVE_MENTION_TRANSFORMER } from "../lexical/transformers/WaveMentionTransformer";
import type { ApiWaveParticipationRequirement } from "@/generated/models/ApiWaveParticipationRequirement";
import CreateDropContentMissingMediaWarning from "./storm/CreateDropContentMissingMediaWarning";
import type { ApiWaveRequiredMetadata } from "@/generated/models/ApiWaveRequiredMetadata";
import CreateDropContentMissingMetadataWarning from "./storm/CreateDropContentMissingMetadataWarning";
import DragDropPastePlugin from "../lexical/plugins/DragDropPastePlugin";
import { ImageNode } from "../lexical/nodes/ImageNode";

import CreateDropParts from "./storm/CreateDropParts";
import CreateDropActionsRow from "./CreateDropActionsRow";
import { IMAGE_TRANSFORMER } from "../lexical/transformers/ImageTransformer";
import { EMOJI_TRANSFORMER } from "../lexical/transformers/EmojiTransformer";
import { SAFE_MARKDOWN_TRANSFORMERS } from "../lexical/transformers/markdownTransformers";
import EnterKeyPlugin from "../lexical/plugins/enter/EnterKeyPlugin";
import AutoFocusPlugin from "../lexical/plugins/AutoFocusPlugin";
import { EmojiNode } from "../lexical/nodes/EmojiNode";
import CreateDropEmojiPicker from "@/components/waves/CreateDropEmojiPicker";
import EmojiPlugin from "../lexical/plugins/emoji/EmojiPlugin";
import PlainTextPastePlugin from "../lexical/plugins/PlainTextPastePlugin";
import { exportDropMarkdown } from "@/components/waves/drops/normalizeDropMarkdown";
import EditablePlugin from "../lexical/plugins/EditablePlugin";
import RootBlockGuardPlugin from "../lexical/plugins/RootBlockGuardPlugin";
import DraftReadyPlugin from "../lexical/plugins/DraftReadyPlugin";

export interface CreateDropContentHandles {
  clearEditorState: () => void;
}

const CreateDropContent = forwardRef<
  CreateDropContentHandles,
  {
    readonly waveId: string | null;
    readonly viewType: CreateDropViewType;
    readonly editorState: EditorState | null;
    readonly type: CreateDropType;
    readonly drop: CreateDropConfig | null;
    readonly loading: boolean;
    readonly submitOnEnter?: boolean | undefined;
    readonly canAddPart: boolean;
    readonly canSubmit: boolean;
    readonly missingMedia: ApiWaveParticipationRequirement[];
    readonly missingMetadata: ApiWaveRequiredMetadata[];
    readonly onDrop?: (() => void) | undefined;
    readonly onEditorState: (editorState: EditorState) => void;
    readonly onUploadEditorStateChange: (editorState: EditorState) => void;
    /** Takes the editor's start once, before any input; see DraftReadyPlugin. */
    readonly onInitialEditorState?:
      | ((editorState: EditorState) => void)
      | undefined;
    readonly onReferencedNft: (referencedNft: ReferencedNft) => void;
    readonly onMentionedUser: (
      mentionedUser: Omit<MentionedUser, "current_handle">
    ) => void;
    readonly onMentionedWave: (mentionedWave: MentionedWave) => void;
    readonly setFiles: (files: File[]) => void;
    readonly onViewClick: () => void;
    readonly onDropPart: () => void;
    readonly children?: React.ReactNode | undefined;
  }
>(
  (
    {
      viewType,
      editorState,
      type,
      drop,
      loading,
      submitOnEnter = true,
      canAddPart,
      canSubmit,
      waveId,
      missingMedia,
      missingMetadata,
      onEditorState,
      onUploadEditorStateChange,
      onInitialEditorState,
      onReferencedNft,
      onMentionedUser,
      onMentionedWave,
      onDrop,
      setFiles,
      onViewClick,
      onDropPart,
      children,
    },
    ref
  ) => {
    const locale = useBrowserLocale();
    const draftContext = useContext(CreateDropDraftContext);
    const initialMarkdown =
      draftContext?.initialDrop?.parts.at(-1)?.content ?? "";
    const editorConfig: InitialConfigType = {
      namespace: "User Drop",
      nodes: [
        MentionNode,
        HashtagNode,
        WaveMentionNode,
        HeadingNode,
        ListNode,
        ListItemNode,
        QuoteNode,
        CodeNode,
        CodeHighlightNode,
        TableNode,
        TableCellNode,
        TableRowNode,
        AutoLinkNode,
        LinkNode,
        HorizontalRuleNode,
        ImageNode,
        EmojiNode,
      ],
      editorState:
        editorState ??
        (initialMarkdown
          ? () =>
              $convertFromMarkdownString(initialMarkdown, [
                ...SAFE_MARKDOWN_TRANSFORMERS,
                MENTION_TRANSFORMER,
                HASHTAG_TRANSFORMER,
                WAVE_MENTION_TRANSFORMER,
                IMAGE_TRANSFORMER,
                EMOJI_TRANSFORMER,
              ])
          : null),
      onError(error: Error): void {
        throw error;
      },
      theme: ExampleTheme,
      editable: !loading,
    };

    const onEditorStateChange = (nextEditorState: EditorState) => {
      if (loading) {
        return;
      }
      onEditorState(nextEditorState);
    };

    const onMentionedUserAdded = (
      user: Omit<MentionedUser, "current_handle">
    ) => {
      if (loading) {
        return;
      }
      onMentionedUser(user);
    };
    const onMentionedWaveAdded = (wave: MentionedWave) => {
      if (loading) {
        return;
      }
      onMentionedWave(wave);
    };
    const onHashtagAdded = (hashtag: ReferencedNft) => {
      if (loading) {
        return;
      }
      onReferencedNft(hashtag);
    };

    const showToggleViewButton = viewType === CreateDropViewType.COMPACT;

    const getPlaceHolderText = () => {
      switch (type) {
        case CreateDropType.DROP:
          // This legacy editor's only remaining consumer is the create-wave
          // Description step, so the placeholder speaks to that context.
          return t(locale, "waves.create.description.placeholder");
        case CreateDropType.QUOTE:
          return t(locale, "waves.composer.placeholder.quoteDrop");
        default:
          assertUnreachable(type);
          return "";
      }
    };
    const placeholderText = getPlaceHolderText();

    const urlRegExp = new RegExp(
      /((([A-Za-z]{3,9}:(?:\/\/)?)(?:[-;:&=+$,\w]+@)?[A-Za-z0-9.-]+|(?:www.|[-;:&=+$,\w]+@)[A-Za-z0-9.-]+)((?:\/[+~%/.\w-_]*)?\??(?:[-+=&;%@.\w_]*)#?(?:[\w]*))?)/
    );
    function validateUrl(url: string): boolean {
      return url === "https://" || urlRegExp.test(url);
    }

    const clearEditorRef = useRef<ClearEditorPluginHandles | null>(null);

    const clearEditorState = () => {
      clearEditorRef.current?.clearEditorState();
    };

    useImperativeHandle(ref, () => ({
      clearEditorState,
    }));

    const currentPartCount = (drop?.parts.length ?? 0) + 1;
    const [charsCount, setCharsCount] = useState(0);
    useEffect(() => {
      if (!editorState) {
        setCharsCount(0);
        return;
      }
      const markdown = exportDropMarkdown(editorState, [
        ...SAFE_MARKDOWN_TRANSFORMERS,
        MENTION_TRANSFORMER,
        HASHTAG_TRANSFORMER,
        WAVE_MENTION_TRANSFORMER,
        IMAGE_TRANSFORMER,
        EMOJI_TRANSFORMER,
      ]);
      setCharsCount(markdown.length);
    }, [editorState]);

    const [isStormMode, setIsStormMode] = useState(
      (draftContext?.initialDrop?.parts.length ?? 0) > 1
    );
    const breakIntoStorm = () => {
      if (loading) {
        return;
      }
      onDropPart();
      setIsStormMode(true);
    };

    const mentionsPluginRef = useRef<NewMentionsPluginHandles | null>(null);
    const isMentionsOpen = () => !!mentionsPluginRef.current?.isMentionsOpen();

    const hashtagPluginRef = useRef<NewHastagsPluginHandles | null>(null);
    const isHashtagsOpen = () => !!hashtagPluginRef.current?.isHashtagsOpen();

    const waveMentionsPluginRef = useRef<NewWaveMentionsPluginHandles | null>(
      null
    );
    const isWaveMentionsOpen = () =>
      !!waveMentionsPluginRef.current?.isWaveMentionsOpen();

    const canSubmitWithEnter = () =>
      submitOnEnter &&
      !isMentionsOpen() &&
      !isHashtagsOpen() &&
      !isWaveMentionsOpen();

    const canSubmitRef = useRef(canSubmit);
    const onDropRef = useRef(onDrop);
    const loadingRef = useRef(loading);

    useEffect(() => {
      canSubmitRef.current = canSubmit;
    }, [canSubmit]);

    useEffect(() => {
      onDropRef.current = onDrop;
    }, [onDrop]);

    useEffect(() => {
      loadingRef.current = loading;
    }, [loading]);

    const handleSubmit = useCallback(() => {
      if (loadingRef.current || !canSubmitRef.current || !onDropRef.current) {
        return;
      }
      onDropRef.current();
    }, []);

    return (
      <div className="tailwind-scope">
        {showToggleViewButton && (
          <ToggleViewButtonPlugin
            disabled={loading}
            onViewClick={onViewClick}
          />
        )}
        <LexicalComposer initialConfig={editorConfig}>
          <div className="tw-flex tw-items-end tw-gap-x-3">
            <div className="tw-relative tw-w-full">
              <RichTextPlugin
                contentEditable={
                  <div className="tw-relative">
                    <ContentEditable
                      spellCheck={true}
                      autoCorrect="on"
                      aria-disabled={loading}
                      ariaLabel={draftContext?.label ?? placeholderText}
                      aria-invalid={draftContext?.invalid}
                      ariaDescribedBy={
                        draftContext?.invalid ? draftContext.errorId : undefined
                      }
                      ariaRequired={draftContext ? true : undefined}
                      className={`${
                        viewType === CreateDropViewType.COMPACT
                          ? "editor-input-one-liner tw-pr-12"
                          : "editor-input-multi-liner"
                      } tw-form-input tw-block tw-w-full tw-resize-none tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-py-3 tw-pl-3 tw-text-md tw-font-normal tw-leading-6 tw-text-iron-50 tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-800 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-500 hover:tw-ring-iron-700 focus:tw-bg-iron-900 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400`}
                    />
                    <div className="tw-absolute tw-right-2 tw-top-0 tw-flex tw-h-full tw-items-start tw-justify-center tw-py-2">
                      <CreateDropEmojiPicker disabled={loading} />
                    </div>
                  </div>
                }
                placeholder={
                  <span
                    className={`editor-placeholder ${
                      viewType === CreateDropViewType.COMPACT
                        ? "tw-top-1/2 -tw-translate-y-1/2 tw-leading-6"
                        : ""
                    }`}
                  >
                    {placeholderText}
                  </span>
                }
                ErrorBoundary={LexicalErrorBoundary}
              />
              <EditablePlugin editable={!loading} />
              <HistoryPlugin />

              <OnChangePlugin
                onChange={onEditorStateChange}
                ignoreHistoryMergeTagChange={false}
              />
              {onInitialEditorState && (
                <DraftReadyPlugin onReady={onInitialEditorState} />
              )}
              <RootBlockGuardPlugin />
              <NewMentionsPlugin
                waveId={waveId}
                onSelect={onMentionedUserAdded}
                ref={mentionsPluginRef}
              />
              <NewWaveMentionsPlugin
                onSelect={onMentionedWaveAdded}
                ref={waveMentionsPluginRef}
              />
              <NewHashtagsPlugin
                onSelect={onHashtagAdded}
                ref={hashtagPluginRef}
              />
              <MaxLengthPlugin maxLength={MAX_DROP_PART_UTF16_UNITS} />
              <DragDropPastePlugin
                disabled={loading}
                onAttachmentFiles={setFiles}
                onUploadEditorStateChange={onUploadEditorStateChange}
              />
              <ListPlugin />
              <PlainTextPastePlugin disabled={loading} />
              <MarkdownShortcutPlugin
                transformers={SAFE_MARKDOWN_TRANSFORMERS}
              />
              <TabIndentationPlugin />
              <LinkPlugin validateUrl={validateUrl} />
              <ClearEditorPlugin ref={clearEditorRef} />
              <EnterKeyPlugin
                handleSubmit={handleSubmit}
                canSubmitWithEnter={canSubmitWithEnter}
                disabled={loading}
              />
              {draftContext?.autoFocus !== false && <AutoFocusPlugin />}
              <EmojiPlugin disabled={loading} />
            </div>
            {children && <div>{children}</div>}
          </div>
        </LexicalComposer>
        <CreateDropParts
          partsCount={drop?.parts.length ?? 0}
          currentPartCount={currentPartCount}
          charsCount={charsCount}
          isStormMode={isStormMode}
        />
        <CreateDropActionsRow
          canAddPart={canAddPart}
          isStormMode={isStormMode}
          setFiles={setFiles}
          breakIntoStorm={breakIntoStorm}
          disabled={loading}
        />
        {(!!missingMedia.length || !!missingMetadata.length) && (
          <div className="tw-mt-4 tw-flex tw-items-center tw-gap-x-6">
            {!!missingMedia.length && (
              <CreateDropContentMissingMediaWarning
                missingMedia={missingMedia}
              />
            )}
            {!!missingMetadata.length && (
              <CreateDropContentMissingMetadataWarning
                missingMetadata={missingMetadata}
              />
            )}
          </div>
        )}
      </div>
    );
  }
);

CreateDropContent.displayName = "CreateDropContent";
export default CreateDropContent;
