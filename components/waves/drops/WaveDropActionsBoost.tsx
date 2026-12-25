"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import { useAuth } from "@/components/auth/Auth";
import BoostIcon from "@/components/common/icons/BoostIcon";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { canShowDropBoostAction } from "@/helpers/waves/drop-boost.helpers";
import { useDropBoostMutation } from "@/hooks/drops/useDropBoostMutation";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import { AnimatePresence, motion } from "framer-motion";
import React, { useCallback, useEffect, useRef, useState } from "react";
import DropActionTooltip from "./DropActionTooltip";

interface WaveDropActionsBoostProps {
  readonly drop: ExtendedDrop;
  readonly showCount?: boolean;
}

const WaveDropActionsBoost: React.FC<WaveDropActionsBoostProps> = ({
  drop,
  showCount = true,
}) => {
  const locale = useBrowserLocale();
  const auth = useAuth();
  const { connectedProfile } = auth;
  const { toggleBoost, isPending } = useDropBoostMutation();
  const [isAnimating, setIsAnimating] = useState(false);
  const animationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isTemporaryDrop = drop.id.startsWith("temp-");
  const canShowBoost =
    canReplyFromSession(auth) &&
    canShowDropBoostAction({ drop, connectedProfile });
  const canBoost = canShowBoost && !isTemporaryDrop && !!connectedProfile;
  const isBoosted = drop.context_profile_context?.boosted ?? false;
  const boostCount = drop.boosts;

  useEffect(() => {
    return () => {
      if (animationTimeoutRef.current) {
        clearTimeout(animationTimeoutRef.current);
      }
    };
  }, []);

  const handleClick = useCallback(() => {
    if (!canBoost || isPending) return;

    // Clear any existing timeout before setting a new one
    if (animationTimeoutRef.current) {
      clearTimeout(animationTimeoutRef.current);
    }

    setIsAnimating(true);
    toggleBoost(drop);

    // Reset animation state
    animationTimeoutRef.current = setTimeout(() => setIsAnimating(false), 300);
  }, [canBoost, isPending, toggleBoost, drop]);

  if (!canShowBoost) {
    return null;
  }

  return (
    <DropActionTooltip
      content={
        <span className="tw-text-xs">
          {isBoosted
            ? t(locale, "waves.dropControls.dropActions.removeBoost")
            : t(locale, "waves.dropControls.dropActions.boost")}
        </span>
      }
      disabled={!canBoost || isPending}
    >
      <button
        className={`tw-group/boost tw-flex tw-h-7 tw-min-w-7 tw-items-center tw-justify-center tw-gap-x-1 tw-rounded-full tw-border-0 tw-bg-transparent tw-px-1.5 tw-text-xs tw-font-medium tw-leading-5 tw-transition-colors tw-duration-200 tw-ease-out desktop-hover:hover:tw-bg-iron-800 ${
          canBoost ? "tw-cursor-pointer" : "tw-cursor-default tw-opacity-50"
        } ${
          isBoosted
            ? "tw-text-orange-400 desktop-hover:hover:tw-text-orange-300"
            : "tw-text-iron-400 desktop-hover:hover:tw-text-orange-400"
        }`}
        onClick={handleClick}
        disabled={!canBoost || isPending}
        aria-label={
          isBoosted
            ? t(locale, "waves.dropControls.dropActions.removeBoostLabel")
            : t(locale, "waves.dropControls.dropActions.boostLabel")
        }
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={isBoosted ? "boosted" : "not-boosted"}
            initial={isAnimating ? { scale: 0.5, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="tw-flex tw-items-center"
          >
            <BoostIcon
              className={`tw-size-5 tw-flex-shrink-0 tw-transition tw-duration-300 tw-ease-out ${
                isBoosted ? "tw-drop-shadow-[0_0_4px_rgba(251,146,60,0.5)]" : ""
              }`}
              variant={isBoosted ? "filled" : "outlined"}
            />
          </motion.div>
        </AnimatePresence>
        {showCount && boostCount > 0 && (
          <motion.span
            key={boostCount}
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className="tw-text-xs tw-font-medium"
          >
            {boostCount}
          </motion.span>
        )}
      </button>
    </DropActionTooltip>
  );
};

export default WaveDropActionsBoost;
