"use client";

import "@/i18n/namespaces/wave-stream-controls";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import type { SignAppGrant } from "@/components/auth/authAppSignedMessagesGrant";
import { E2eeDialog } from "@/components/e2ee/ui/E2eeDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatZonedClockTime } from "@/lib/display-time-zone/waveDropTimeFormat";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import type { PostResult } from "@/lib/wave-peer/public-publish";
import { openPeerAccount } from "@/lib/wave-peer/public-account";
import type { PeerInstallation } from "@/lib/wave-peer/public-installation";
import {
  isValidPublicText,
  type PublicPost,
} from "@/lib/wave-peer/public-packet";
import {
  initialPanel,
  PublicPanel,
  type PanelState,
} from "@/lib/wave-peer/public-panel";
import type { PublicIdentity } from "@/lib/wave-peer/public-scope";

const control =
  "tw-min-h-10 tw-rounded-lg tw-border-0 tw-px-4 tw-text-sm tw-font-semibold tw-transition-colors disabled:tw-cursor-not-allowed disabled:tw-opacity-60 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";
const primary = control + " tw-bg-white tw-text-iron-950 hover:tw-bg-iron-200";
const secondary =
  control + " tw-bg-iron-800 tw-text-white hover:tw-bg-iron-700";

interface PublicWaveDialogProps {
  readonly installation: PeerInstallation;
  readonly viewer: PublicIdentity;
  readonly sign: SignAppGrant;
  readonly canPost: boolean;
  readonly onClose: () => void;
}

function Log({
  posts,
  address,
  checking,
}: {
  readonly checking: boolean;
  readonly posts: readonly PublicPost[];
  readonly address: string;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const tail = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const last = posts.at(-1)?.id;
  useLayoutEffect(() => {
    const element = tail.current;
    if (element && following.current) element.scrollTop = element.scrollHeight;
  }, [last]);
  return (
    <div
      ref={tail}
      role="log"
      tabIndex={0}
      aria-busy={checking}
      onScroll={({ currentTarget }) => {
        const { scrollHeight, scrollTop, clientHeight } = currentTarget;
        following.current = scrollHeight - scrollTop - clientHeight < 32;
      }}
      aria-relevant="additions"
      aria-label={t(locale, "waves.streamControls.peer.timeline")}
      className="tw-max-h-[38dvh] tw-min-h-32 tw-space-y-3 tw-overflow-y-auto tw-overscroll-contain tw-rounded-lg tw-bg-iron-950 tw-p-3 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
    >
      {posts.length === 0 && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">
          {t(locale, "waves.streamControls.peer.empty")}
        </p>
      )}
      {posts.map((post) => (
        <article
          key={post.id}
          data-peer-event-id={post.id}
          data-peer-author={post.author}
          className="tw-min-w-0 tw-space-y-1"
        >
          <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-2 tw-text-xs tw-text-iron-400">
            <span
              title={post.author}
              className="tw-font-semibold tw-text-iron-200"
            >
              {post.author === address
                ? t(locale, "waves.streamControls.peer.myMessage")
                : post.author.slice(0, 6) + "…" + post.author.slice(-4)}
            </span>
            <time dateTime={new Date(post.claimedAt).toISOString()}>
              {formatZonedClockTime(new Date(post.claimedAt), {
                zone,
                formatLocale: locale,
              })}
            </time>
          </div>
          <p
            dir="auto"
            className="tw-m-0 tw-whitespace-pre-wrap tw-break-words tw-text-sm tw-leading-6 tw-text-iron-100"
          >
            {post.text}
          </p>
        </article>
      ))}
    </div>
  );
}

function Composer({
  send,
  input,
  busy,
  visible,
  checking,
}: {
  readonly input: RefObject<HTMLTextAreaElement | null>;
  readonly send: (text: string) => Promise<PostResult> | undefined;
  readonly visible: boolean;
  readonly busy: boolean;
  readonly checking: boolean;
}) {
  const locale = useBrowserLocale();
  const id = useId();
  const [draft, setDraft] = useState("");
  const submitting = useRef(false);
  if (!visible) return null;
  const valid = isValidPublicText(draft);
  const invalid = draft.trim().length > 0 && !valid;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || busy || checking || submitting.current) return;
    submitting.current = true;
    input.current?.focus({ preventScroll: true });
    void deliver(draft);
  }

  async function deliver(text: string) {
    try {
      if ((await send(text)) === "accepted") {
        setDraft((current) => (current === text ? "" : current));
      }
    } catch {
      // A missing receipt keeps the text local. Only a new click can send it.
    } finally {
      submitting.current = false;
    }
  }
  return (
    <form onSubmit={submit} className="tw-space-y-1.5">
      <label
        htmlFor={id}
        className="tw-text-sm tw-font-medium tw-text-iron-200"
      >
        {t(locale, "waves.streamControls.peer.message")}
      </label>
      <div className="tw-flex tw-items-end tw-gap-2">
        <textarea
          id={id}
          rows={2}
          value={draft}
          autoComplete="off"
          ref={input}
          onChange={(event) => setDraft(event.currentTarget.value)}
          readOnly={busy}
          aria-invalid={invalid}
          aria-describedby={invalid ? id + "-error" : undefined}
          className="tw-min-w-0 tw-flex-1 tw-resize-y tw-rounded-lg tw-border tw-border-solid tw-border-iron-400 tw-bg-iron-950 tw-p-2.5 tw-text-base tw-text-white focus:tw-border-primary-400 focus:tw-outline-none"
        />
        <button
          type="submit"
          className={primary}
          disabled={!valid || busy || checking}
        >
          {busy
            ? t(locale, "waves.streamControls.peer.sending")
            : t(locale, "waves.streamControls.peer.send")}
        </button>
      </div>
      {invalid && (
        <p
          role="alert"
          id={id + "-error"}
          className="tw-text-red-300 tw-text-sm"
        >
          {t(locale, "waves.streamControls.peer.errorSize")}
        </p>
      )}
    </form>
  );
}

function phaseLabel(locale: MessageLocale, phase: PanelState["phase"]) {
  switch (phase) {
    case "connected":
      return t(locale, "waves.streamControls.peer.connected");
    case "joining":
      return t(locale, "waves.streamControls.peer.joining");
    case "sending":
      return t(locale, "waves.streamControls.peer.sending");
    case "leaving":
      return t(locale, "waves.streamControls.peer.leaving");
    case "left":
      return t(locale, "waves.streamControls.peer.left");
    case "paused":
    case "offline":
      return t(locale, "waves.streamControls.peer.offline");
    case "join":
      return t(locale, "waves.streamControls.peer.consent");
    case "checking":
    case "pending":
      return t(locale, "waves.streamControls.peer.pending");
  }
}

function noticeLabel(
  locale: MessageLocale,
  notice: NonNullable<PanelState["notice"]>
) {
  switch (notice) {
    case "membershipInactive":
      return t(locale, "waves.streamControls.peer.membershipInactive");
    case "accessDenied":
      return t(locale, "waves.streamControls.peer.accessDenied");
    case "clockMismatch":
      return t(locale, "waves.streamControls.peer.clockMismatch");
    case "sessionEnded":
      return t(locale, "waves.streamControls.peer.sessionEnded");
    case "joinFailed":
      return t(locale, "waves.streamControls.peer.joinFailed");
    case "leaveFailed":
      return t(locale, "waves.streamControls.peer.leaveFailed");
    case "notSent":
      return t(locale, "waves.streamControls.peer.notSent");
  }
}

function usePublicPanel({
  installation,
  viewer,
  sign,
  canPost,
  onClose,
}: PublicWaveDialogProps) {
  const [state, setState] = useState<PanelState>(initialPanel);
  const controller = useRef<PublicPanel | null>(null);
  const [draftGeneration, setDraftGeneration] = useState(
    initialPanel.generation
  );
  const allowed = useRef(canPost);
  const { address, profileId } = viewer;
  useLayoutEffect(() => {
    allowed.current = canPost;
    if (!canPost) controller.current?.suspend();
  }, [canPost]);
  useLayoutEffect(() => {
    const owner = openPeerAccount(
      installation.route,
      Object.freeze({ address, profileId })
    );
    if (!owner) {
      onClose();
      return;
    }
    const panel = new PublicPanel(
      owner,
      installation,
      sign,
      () => allowed.current
    );
    controller.current = panel;
    const stop = panel.subscribe(() => {
      const next = panel.snapshot();
      if (next.generation !== null) setDraftGeneration(next.generation);
      setState(next);
    });
    panel.start();
    return () => {
      controller.current = null;
      stop();
      panel.close();
    };
  }, [address, profileId, installation, onClose, sign]);

  function dismiss() {
    controller.current?.close();
    onClose();
  }

  return { state, controller, draftGeneration, dismiss };
}

export default function PublicWaveDialog(props: PublicWaveDialogProps) {
  const locale = useBrowserLocale();
  const { state, controller, draftGeneration, dismiss } = usePublicPanel(props);
  const {
    canPost,
    viewer: { address },
  } = props;
  const { phase, notice, peers } = state;
  const connected = canPost && (phase === "connected" || phase === "sending");
  const checking = phase === "checking";
  const stoppedBeforeJoin =
    phase === "offline" &&
    canPost &&
    !state.canLeave &&
    notice === null &&
    !state.deliveryUncertain;
  const status = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const logVisible = connected || (canPost && checking);
  useLayoutEffect(() => {
    if (phase === "connected" && document.activeElement === status.current) {
      input.current?.focus({ preventScroll: true });
    }
  }, [phase]);
  function focusStatus() {
    status.current?.focus({ preventScroll: true });
  }

  return (
    <E2eeDialog
      open
      onClose={dismiss}
      size="md"
      title={t(locale, "waves.streamControls.peer.title")}
      closeLabel={t(locale, "waves.streamControls.peer.close")}
      description={t(locale, "waves.streamControls.peer.description")}
    >
      <div
        data-peer-state={phase}
        data-peer-roster={connected ? peers : undefined}
        className="tw-space-y-4"
      >
        <div
          ref={status}
          role="status"
          tabIndex={-1}
          className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-rounded tw-text-sm tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        >
          {phase === "join" ? (
            <p className="tw-m-0 tw-leading-6">{phaseLabel(locale, phase)}</p>
          ) : (
            <span className="tw-inline-flex tw-items-center tw-gap-2">
              <span
                aria-hidden="true"
                className={
                  "tw-inline-block tw-size-2 tw-rounded-full " +
                  (connected ? "tw-bg-emerald-400" : "tw-bg-iron-400")
                }
              />
              {phaseLabel(locale, phase)}
            </span>
          )}
          {connected && (
            <span className="tw-text-xs tw-text-iron-300">
              {t(locale, "waves.streamControls.peer.peerCount", {
                count: formatInteger(locale, peers),
              })}
            </span>
          )}
          {phase === "paused" && canPost && (
            <p className="tw-m-0 tw-basis-full tw-leading-6">
              {t(locale, "waves.streamControls.peer.backgrounded")}
            </p>
          )}
          {stoppedBeforeJoin && (
            <p className="tw-m-0 tw-basis-full tw-leading-6">
              {t(locale, "waves.streamControls.peer.verificationStopped")}
            </p>
          )}
        </div>
        {(state.deliveryUncertain || notice) && (
          <div
            role="alert"
            className="tw-space-y-2 tw-text-sm tw-text-amber-200"
          >
            {state.deliveryUncertain && (
              <p className="tw-m-0">
                {t(locale, "waves.streamControls.peer.uncertain")}
              </p>
            )}
            {notice && <p className="tw-m-0">{noticeLabel(locale, notice)}</p>}
          </div>
        )}
        {logVisible && (
          <Log posts={state.posts} address={address} checking={checking} />
        )}
        {canPost &&
          (state.canLeave || phase === "paused" || phase === "pending") &&
          notice !== "sessionEnded" && (
            <Composer
              key={draftGeneration}
              input={input}
              visible={logVisible}
              checking={checking}
              busy={phase === "sending"}
              send={(text) => controller.current?.send(text)}
            />
          )}
        <div className="tw-flex tw-flex-wrap tw-justify-end tw-gap-2">
          {state.canLeave && (
            <button
              className={secondary}
              type="button"
              onClick={() => {
                focusStatus();
                void controller.current?.leave();
              }}
            >
              {t(locale, "waves.streamControls.peer.leave")}
            </button>
          )}
          {(phase === "offline" || phase === "left" || phase === "paused") &&
            notice !== "sessionEnded" &&
            canPost && (
              <button
                className={secondary}
                type="button"
                onClick={() => {
                  focusStatus();
                  controller.current?.retry();
                }}
              >
                {t(locale, "waves.streamControls.peer.retry")}
              </button>
            )}
          {phase === "join" && (
            <button
              className={primary}
              type="button"
              disabled={!canPost}
              onClick={() => {
                focusStatus();
                void controller.current?.join();
              }}
            >
              {t(locale, "waves.streamControls.peer.join")}
            </button>
          )}
        </div>
      </div>
    </E2eeDialog>
  );
}
