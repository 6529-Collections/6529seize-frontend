"use client";

import "@/i18n/namespaces/chain-identity";
import { NoSymbolIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@/components/auth/Auth";
import { useChainModerator } from "@/components/chain-waves/useChainModerator";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import {
  isEntryDrop,
  isEntryKnownOutOfRunning,
} from "@/helpers/waves/entry-drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { t } from "@/i18n/messages";
import { apiChainId } from "@/lib/chain-waves/entryGateway";

interface WaveDropActionsDisqualifyProps {
  readonly drop: ApiDrop;
  readonly mobile?: boolean | undefined;
  readonly onSelect: () => void;
}

/**
 * Whether a drop's menu can offer Disqualify, before the rights read: an
 * entry in the running by someone else (its author withdraws it instead),
 * in a wave whose writes go to the 6529 Network now, for an identity
 * signed in as itself. A winner, and an entry the page's decision lookup
 * gives another status, can't be disqualified.
 */
function useDisqualifyOffered(drop: ApiDrop): boolean {
  const auth = useAuth();
  const chainActive = useChainWavesActive();
  const writeCheck = useWavesMoveWriteCheck();
  if (!chainActive || writeCheck !== "known" || !canReplyFromSession(auth)) {
    return false;
  }
  const isAuthor =
    !drop.author.is_anonymous &&
    auth.connectedProfile?.handle === drop.author.handle;
  return (
    !drop.id.startsWith("temp-") &&
    isEntryDrop(drop) &&
    !isAuthor &&
    drop.drop_type !== ApiDropType.Winner &&
    !isEntryKnownOutOfRunning(drop)
  );
}

function DisqualifyItem({
  drop,
  mobile = false,
  onSelect,
}: WaveDropActionsDisqualifyProps) {
  const locale = useBrowserLocale();
  const moderator = useChainModerator(apiChainId(drop.wave) ?? drop.wave.id);
  if (!moderator) {
    return null;
  }
  const buttonClassName = mobile
    ? "tw-flex tw-w-full tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 tw-text-left tw-text-red tw-transition-colors active:tw-bg-iron-800"
    : "tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-iron-300 tw-transition-colors tw-duration-200 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-rose-400";
  const labelClassName = mobile
    ? "tw-text-base tw-font-semibold"
    : "tw-text-sm tw-font-medium";
  const iconClassName = mobile
    ? "tw-size-5 tw-flex-shrink-0"
    : "tw-size-4 tw-flex-shrink-0";
  return (
    <button
      type="button"
      className={buttonClassName}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <NoSymbolIcon aria-hidden="true" className={iconClassName} />
      <span className={labelClassName}>
        {t(locale, "chainIdentity.waves.disqualify.action")}
      </span>
    </button>
  );
}

/**
 * Disqualify in a drop's menu, for a manager or moderator of a wave on the
 * 6529 Network, as the gateway reads the connected wallet's identity. The
 * rights are read only for an entry the menu can offer it on, and the item
 * shows once they say so. `onSelect` opens the confirmation.
 */
export default function WaveDropActionsDisqualify(
  props: WaveDropActionsDisqualifyProps
) {
  return useDisqualifyOffered(props.drop) ? (
    <DisqualifyItem {...props} />
  ) : null;
}
