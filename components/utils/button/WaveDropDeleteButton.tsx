"use client";

import React, { useState } from "react";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import CommonAnimationWrapper from "../animation/CommonAnimationWrapper";
import CommonAnimationOpacity from "../animation/CommonAnimationOpacity";
import DropsListItemDeleteDropModal from "@/components/drops/view/item/options/delete/DropsListItemDeleteDropModal";
import { useChainEntryWriters } from "@/components/chain-waves/useChainEntryWriters";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import { isEntryDrop } from "@/helpers/waves/entry-drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import Button from "./Button";

interface WaveDropDeleteButtonProps {
  readonly drop: ApiDrop;
  readonly className?: string | undefined;
}

const WaveDropDeleteButton: React.FC<WaveDropDeleteButtonProps> = ({
  drop,
  className = "",
}) => {
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const locale = useBrowserLocale();
  const chainEntries = useChainEntryWriters();
  const writeCheck = useWavesMoveWriteCheck();
  // On the 6529 Network the author's delete of an entry is its withdrawal,
  // as in the dialog this button opens. While the page still checks where
  // the wave's writes go, the button keeps its plain name.
  const withdraws =
    isEntryDrop(drop) && chainEntries !== null && writeCheck === "known";

  const onDeleteClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setIsDeleteModalOpen(true);
  };

  return (
    <>
      <Button
        type="button"
        variant="destructiveOutline"
        size="md"
        className={className}
        onClick={onDeleteClick}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth="1.5"
          aria-hidden="true"
          stroke="currentColor"
          className="-tw-ml-1 tw-size-4 tw-flex-shrink-0"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
          />
        </svg>
        <span>
          {t(
            locale,
            withdraws
              ? "waves.drop.actions.withdrawEntry"
              : "waves.drop.actions.deleteDrop"
          )}
        </span>
      </Button>

      <CommonAnimationWrapper mode="sync" initial={true}>
        {isDeleteModalOpen && (
          <CommonAnimationOpacity
            key="modal"
            elementClasses="tw-absolute tw-z-50"
            onClicked={(e) => e.stopPropagation()}
          >
            <DropsListItemDeleteDropModal
              drop={drop}
              closeModal={() => setIsDeleteModalOpen(false)}
              onDropDeleted={() => {
                setTimeout(() => {
                  window.history.back();
                }, 300);
              }}
            />
          </CommonAnimationOpacity>
        )}
      </CommonAnimationWrapper>
    </>
  );
};

export default WaveDropDeleteButton;
