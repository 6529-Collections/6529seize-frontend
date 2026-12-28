"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { GiphyPlaybackToggle } from "@/components/drops/view/item/content/media/GiphyVideoPreview";
import {
  useElementInView,
  usePrefersReducedMotion,
} from "@/components/drops/view/item/content/media/SeizeVideoPlayer.config";
import { usePageVisible } from "@/hooks/usePageVisibility";

export function TweetGif({
  children,
  videoUrl,
}: {
  readonly children: ReactNode;
  readonly videoUrl: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const automaticPause = useRef(false);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [state, setState] = useState<
    "poster" | "playing" | "paused" | "failed"
  >("poster");
  const reducedMotion = usePrefersReducedMotion();
  const inView = useElementInView(frame);
  const visible = usePageVisible() && inView;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!visible || reducedMotion) {
      if (!video.paused) {
        // The pause event can arrive after the card comes back into view.
        automaticPause.current = true;
        video.pause();
      }
    } else if (!userPaused.current) {
      // Autoplay may be blocked. Keep the poster and Play available.
      void video.play().catch(() => undefined);
    }
  }, [visible, reducedMotion]);

  const failed = state === "failed";
  return (
    <div
      ref={setFrame}
      className={
        failed
          ? undefined
          : "tw-relative tw-aspect-video tw-min-h-40 [&>a]:tw-h-full"
      }
    >
      {/* Keep the named poster link focused when the silent video covers it. */}
      {children}
      {!failed && (
        <>
          <video
            ref={videoRef}
            data-testid="twitter-gif"
            src={videoUrl}
            inert
            muted
            loop
            playsInline
            disablePictureInPicture
            preload="none"
            className={`!tw-pointer-events-none tw-absolute tw-inset-0 tw-h-full tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-black tw-object-contain ${state === "poster" ? "tw-opacity-0" : ""}`}
            onPlaying={() => {
              userPaused.current = false;
              setState("playing");
            }}
            onPause={(event) => {
              const automatic = automaticPause.current;
              automaticPause.current = false;
              if (!event.currentTarget.paused) return;
              if (!automatic) userPaused.current = true;
              setState((current) =>
                current === "playing" ? "paused" : current
              );
            }}
            onError={() => setState("failed")}
          />
          <GiphyPlaybackToggle
            videoRef={videoRef}
            playing={state === "playing"}
            autoHide={false}
          />
        </>
      )}
    </div>
  );
}
