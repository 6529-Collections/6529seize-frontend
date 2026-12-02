"use client";

import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import Button from "@/components/utils/button/Button";
import { MEMES_CONTRACT } from "@/constants/constants";
import {
  extractAllNumbers,
  formatAddress,
  isValidPositiveInteger,
} from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { useId, useState } from "react";
import { ReviewDistributionPlanTableSubscriptionFooterModal } from "./ReviewDistributionPlanTableSubscriptionFooterModal";

export function ConfirmTokenIdModal(
  props: Readonly<{
    plan: AllowlistDescription;
    initialTokenId?: string | undefined;
    show?: boolean;
    onConfirm(tokenId: string): void;
    onClose?: (() => void) | undefined;
    onAfterLeave?: () => void;
  }>
) {
  const locale = useBrowserLocale();
  const contract = MEMES_CONTRACT;
  const numbers = extractAllNumbers(props.plan.name);
  const initialTokenId = props.initialTokenId ?? numbers[0]?.toString() ?? "";
  const [draftTokenId, setDraftTokenId] = useState<string | null>(null);
  const tokenId =
    draftTokenId ??
    (isValidPositiveInteger(initialTokenId) ? initialTokenId : "");
  const tokenIdHintId = useId();

  const isValid = isValidPositiveInteger(tokenId);

  const handleConfirm = () => {
    if (isValid) {
      props.onConfirm(tokenId);
    }
  };

  return (
    <ReviewDistributionPlanTableSubscriptionFooterModal
      show={props.show ?? true}
      onAfterLeave={() => {
        setDraftTokenId(null);
        props.onAfterLeave?.();
      }}
      title={t(locale, "emma.review.confirmToken")}
      description={t(locale, "emma.review.modalContract", {
        contract: formatAddress(contract),
      })}
      onClose={props.onClose ?? (() => {})}
      closeButton={props.onClose !== undefined}
      isDismissable={props.onClose !== undefined}
      footer={
        <Button size="sm" disabled={!isValid} onClick={handleConfirm}>
          {t(locale, "emma.review.confirm")}
        </Button>
      }
    >
      <label className="tw-flex tw-items-center tw-gap-3 tw-text-sm">
        {t(locale, "emma.review.tokenLabel")}
        <input
          className="tw-w-28 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-base tw-text-iron-50 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-text-sm"
          min={1}
          step={1}
          type="number"
          aria-describedby={tokenIdHintId}
          value={tokenId}
          onChange={(e) => {
            setDraftTokenId(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && isValid) {
              handleConfirm();
            }
          }}
        />
        <span id={tokenIdHintId} className="tw-sr-only">
          {t(locale, "emma.review.tokenHint")}
        </span>
      </label>
    </ReviewDistributionPlanTableSubscriptionFooterModal>
  );
}
