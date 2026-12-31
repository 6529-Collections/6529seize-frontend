import { Transition } from "@headlessui/react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useEffect, useRef, useState, type RefObject } from "react";
import { WaveDropVoteSummary } from "./WaveDropVoteSummary";

interface MemesDropStickyVoteBarProps {
  readonly drop: ExtendedDrop;
  readonly inlineVoteRef: RefObject<HTMLDivElement | null>;
  readonly canShowVote: boolean;
  readonly onVoteClick: () => void;
}

export function MemesDropStickyVoteBar({
  drop,
  inlineVoteRef,
  canShowVote,
  onVoteClick,
}: MemesDropStickyVoteBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const inline = inlineVoteRef.current;
    const bar = barRef.current;
    const scroll = inline?.closest("[data-single-drop-scroll]");
    // The overlay header and scroll area share a column in SingleWaveDropWrapper.
    const header = scroll?.parentElement?.querySelector(
      "[data-single-drop-header]"
    );
    if (!inline || !bar || !scroll || !header) return;

    const updateVisibility = () => {
      setVisible(
        scroll.scrollTop > 0 &&
          inline.getBoundingClientRect().bottom <=
            header.getBoundingClientRect().bottom
      );
    };

    scroll.addEventListener("scroll", updateVisibility, { passive: true });
    const observer = new ResizeObserver(() => {
      updateVisibility();
      setHeight(bar.offsetHeight);
    });
    observer.observe(bar);
    observer.observe(inline);
    observer.observe(header);
    if (bar.parentElement) observer.observe(bar.parentElement);
    return () => {
      observer.disconnect();
      scroll.removeEventListener("scroll", updateVisibility);
    };
  }, [inlineVoteRef]);

  return (
    <>
      {visible && (
        <div
          aria-hidden="true"
          className="sm:tw-hidden"
          // The scroll container already reserves the safe area.
          style={{
            height: `max(0px, calc(${height}px - env(safe-area-inset-bottom, 0px)))`,
          }}
        />
      )}
      <Transition
        as="div"
        ref={barRef}
        show={visible}
        unmount={false}
        inert={!visible}
        data-testid="main-stage-sticky-vote"
        className="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-20 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-bg-iron-950/90 tw-px-4 tw-pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] tw-pt-2 tw-backdrop-blur-md tw-transition-transform tw-duration-150 tw-ease-out data-[closed]:tw-translate-y-full motion-reduce:tw-transition-none sm:tw-hidden"
      >
        <WaveDropVoteSummary
          drop={drop}
          canShowVote={canShowVote}
          onVoteClick={onVoteClick}
          variant="bar"
        />
      </Transition>
    </>
  );
}
