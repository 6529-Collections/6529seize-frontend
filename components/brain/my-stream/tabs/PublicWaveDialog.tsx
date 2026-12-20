"use client";

import "@/i18n/namespaces/wave-stream-controls";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { SignAppGrant } from "@/components/auth/authAppSignedMessagesGrant";
import { E2eeDialog } from "@/components/e2ee/ui/E2eeDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatZonedClockTime } from "@/lib/display-time-zone/waveDropTimeFormat";
import { t } from "@/i18n/messages";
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
}: {
  readonly posts: readonly PublicPost[];
  readonly address: string;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const tail = useRef<HTMLDivElement>(null);
  const last = posts.at(-1)?.id;
  useLayoutEffect(() => {
    const element = tail.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [last]);
  return (
    <div
      ref={tail}
      role="log"
      aria-relevant="additions"
      aria-label={t(locale, "waves.streamControls.peer.timeline")}
      className="tw-max-h-[38dvh] tw-min-h-32 tw-space-y-3 tw-overflow-y-auto tw-overscroll-contain tw-rounded-lg tw-bg-iron-950 tw-p-3"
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
  busy,
  visible,
  checking,
}: {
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
          maxLength={2048}
          onChange={(event) => setDraft(event.currentTarget.value)}
          disabled={busy}
          aria-invalid={invalid}
          aria-describedby={invalid ? id + "-error" : undefined}
          className="tw-min-w-0 tw-flex-1 tw-resize-y tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-950 tw-p-2.5 tw-text-base tw-text-white focus:tw-border-primary-400 focus:tw-outline-none"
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

export default function PublicWaveDialog({
  installation,
  viewer,
  sign,
  canPost,
  onClose,
}: PublicWaveDialogProps) {
  const locale = useBrowserLocale();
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

  const { phase, notice, peers } = state;
  const connected = canPost && (phase === "connected" || phase === "sending");
  const checking = phase === "checking";
  const status =
    phase === "offline" ||
    phase === "join" ||
    phase === "pending" ||
    phase === "checking"
      ? null
      : phase;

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
          role="status"
          className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-text-sm tw-text-iron-200"
        >
          {phase !== "join" && (
            <span className="tw-inline-flex tw-items-center tw-gap-2">
              <span
                aria-hidden="true"
                className={
                  "tw-inline-block tw-size-2 tw-rounded-full " +
                  (connected ? "tw-bg-emerald-400" : "tw-bg-iron-400")
                }
              />
              {status
                ? t(locale, `waves.streamControls.peer.${status}`)
                : t(locale, "waves.streamControls.peer.pending")}
            </span>
          )}
          {connected && (
            <span className="tw-text-xs tw-text-iron-300">
              {t(locale, "waves.streamControls.peer.peerCount", {
                count: peers,
              })}
            </span>
          )}
        </div>
        {notice && (
          <p role="alert" className="tw-text-sm tw-text-amber-200">
            {t(locale, `waves.streamControls.peer.${notice}`)}
          </p>
        )}
        {phase === "join" && (
          <p className="tw-text-sm tw-leading-6 tw-text-iron-200">
            {t(locale, "waves.streamControls.peer.consent")}
          </p>
        )}
        {connected && <Log posts={state.posts} address={address} />}
        {checking && <div aria-hidden="true" className="tw-min-h-28" />}
        {canPost && state.canLeave && notice !== "sessionEnded" && (
          <Composer
            key={draftGeneration}
            visible={connected || checking}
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
                void controller.current?.leave();
              }}
            >
              {t(locale, "waves.streamControls.peer.leave")}
            </button>
          )}
          {phase === "offline" && notice !== "sessionEnded" && (
            <button
              className={secondary}
              type="button"
              onClick={() => controller.current?.retry()}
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
