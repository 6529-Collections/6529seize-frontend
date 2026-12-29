"use client";

import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import Button from "@/components/utils/button/Button";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { deleteDrop } from "@/services/api/signed-drop-writes";
import { isSignedWriteCancelled } from "@/lib/device-signing/signing-decision";
import {
  Description,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Fragment, useContext, useRef, useState } from "react";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { createPortal } from "react-dom";
import {
  chainWriteDetails,
  chainWriteFailure,
  withdrawalPendingMessage,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import {
  invalidateChainEntryQueries,
  useChainEntryWriters,
} from "@/components/chain-waves/useChainEntryWriters";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import {
  isEntryDrop,
  type EntryMarkedDrop,
} from "@/helpers/waves/entry-drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import { ChainEntryPendingError } from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { useProfileActionSession } from "@/hooks/useProfileActionSession";

interface DeleteCopy {
  readonly title: MessageKey;
  readonly description: MessageKey;
  readonly action: MessageKey;
  readonly done: MessageKey;
  readonly failed: MessageKey;
}

/**
 * The dialog's words for each kind of delete: a withdrawal on the 6529
 * Network, or 6529.io's delete of a drop or of a post. Whole messages per
 * kind, so no sentence is put together from fragments.
 */
const DELETE_COPY: Readonly<Record<"withdraw" | "drop" | "post", DeleteCopy>> =
  {
    withdraw: {
      title: "waves.drop.actions.withdrawEntry",
      description: "waves.drop.actions.delete.withdrawConfirm",
      action: "waves.drop.actions.delete.withdraw",
      done: "waves.drop.actions.delete.entryWithdrawn",
      failed: "waves.drop.actions.delete.withdrawFailed",
    },
    drop: {
      title: "waves.drop.actions.deleteDrop",
      description: "waves.drop.actions.delete.dropConfirm",
      action: "waves.drop.actions.delete.delete",
      done: "waves.drop.actions.delete.dropDeleted",
      failed: "waves.drop.actions.delete.dropFailed",
    },
    post: {
      title: "waves.drop.actions.deletePost",
      description: "waves.drop.actions.delete.postConfirm",
      action: "waves.drop.actions.delete.delete",
      done: "waves.drop.actions.delete.postDeleted",
      failed: "waves.drop.actions.delete.postFailed",
    },
  };

export default function DropsListItemDeleteDropModal({
  drop,
  closeModal,
  onDropDeleted,
}: {
  readonly drop: Pick<ApiDrop, "id" | "drop_type"> &
    Pick<EntryMarkedDrop, "competition_entry"> & {
      readonly wave: Pick<ApiDrop["wave"], "id">;
    };
  readonly closeModal: () => void;
  readonly onDropDeleted?: (() => void) | undefined;
}) {
  const auth = useContext(AuthContext);
  const { setToast } = auth;
  const {
    hasProfileSession: hasDeleteSession,
    isSessionActive,
    requestAuth,
  } = useProfileActionSession(auth);
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const { processDropRemoved } = useMyStreamActions();
  const queryClient = useQueryClient();
  const locale = useBrowserLocale();
  // On the 6529 Network an entry's delete is its author's withdrawal; the
  // delete controls offer it to the author only. An entry the API still
  // types as chat is an entry here too: its delete never goes to 6529.io
  // in a wave that moved, or while the page checks where its writes go.
  const chainEntries = useChainEntryWriters();
  const writeCheck = useWavesMoveWriteCheck();
  const isEntry = isEntryDrop(drop);
  const chainWithdrawal = isEntry ? chainEntries : null;
  // The dialog speaks of a withdrawal only once that is where it goes.
  const withdrawCopy = chainWithdrawal !== null && writeCheck === "known";

  // A chat-typed entry is a "drop" only where its delete is a withdrawal;
  // elsewhere the wording stays as it was.
  const deletedKind =
    drop.drop_type === ApiDropType.Participatory ||
    (chainWithdrawal !== null && drop.drop_type === ApiDropType.Chat)
      ? "drop"
      : "post";
  const copy = DELETE_COPY[withdrawCopy ? "withdraw" : deletedKind];

  const [mutating, setMutating] = useState(false);
  const deleteDropMutation = useMutation({
    mutationFn: async () =>
      chainWithdrawal
        ? await chainWithdrawal.withdrawEntry({ dropId: drop.id })
        : await deleteDrop({ dropId: drop.id, waveId: drop.wave.id }),
    onSuccess: () => {
      // On the 6529 Network a block holds it; its block is final later.
      setToast(
        chainWithdrawal
          ? {
              title: t(locale, copy.done),
              description: inBlockWords(locale).note,
              type: "warning",
            }
          : { message: t(locale, copy.done), type: "warning" }
      );
      invalidateDrops();
      if (chainWithdrawal) {
        void invalidateChainEntryQueries(queryClient, drop.wave.id).catch(
          () => undefined
        );
      }
      processDropRemoved(drop.wave.id, drop.id);
      if (onDropDeleted) {
        onDropDeleted();
      } else {
        closeModal();
      }
    },
    onError: (error) => {
      // Cancelled at the signing prompt: nothing was sent.
      if (isSignedWriteCancelled(error) || isUserRejectedSigningError(error)) {
        return;
      }
      // Sent, in no block yet: it may still land.
      if (error instanceof ChainEntryPendingError) {
        setToast({
          message: withdrawalPendingMessage(locale, error.message),
          type: "warning",
        });
        return;
      }
      // The 6529 Network's reason in plain words, with no second line;
      // 6529.io's own wording for its delete.
      setToast({
        type: "error",
        title: t(locale, copy.failed),
        description:
          chainIdentityPointer(locale, error) ??
          chainWriteFailure(
            locale,
            error,
            t(locale, "common.pleaseTryAgain"),
            "withdrawal"
          ),
        details: chainWriteDetails(error),
      });
    },
    onSettled: () => {
      setMutating(false);
    },
  });

  const onDelete = async () => {
    if (!hasDeleteSession || mutating) {
      return;
    }
    setMutating(true);
    // On the 6529 Network the withdrawal carries its own signature.
    const { success } = chainWithdrawal
      ? { success: true }
      : await requestAuth();
    if (!success || !isSessionActive()) {
      setMutating(false);
      return;
    }
    try {
      await deleteDropMutation.mutateAsync();
    } catch {
      // The mutation callbacks own the visible error state and reset loading.
    }
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  const dismissDelete = () => {
    if (!mutating) closeModal();
  };
  useAndroidBackLayer(hasDeleteSession, dialogRef, dismissDelete);

  if (!hasDeleteSession) return null;

  return createPortal(
    <Transition appear show as={Fragment}>
      <Dialog
        ref={dialogRef}
        className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1020] tw-cursor-default"
        onClose={dismissDelete}
      >
        <TransitionChild
          as={Fragment}
          enter="tw-transition-opacity tw-duration-200 tw-ease-out motion-reduce:tw-transition-none"
          enterFrom="tw-opacity-0"
          enterTo="tw-opacity-100"
          leave="tw-transition-opacity tw-duration-150 tw-ease-in motion-reduce:tw-transition-none"
          leaveFrom="tw-opacity-100"
          leaveTo="tw-opacity-0"
        >
          <DialogBackdrop className="tw-fixed tw-inset-0 tw-bg-gray-600/50" />
        </TransitionChild>

        <div className="tw-fixed tw-inset-0 tw-overflow-y-auto">
          <div className="tw-flex tw-min-h-full tw-items-end tw-justify-center tw-p-4 tw-text-center sm:tw-items-center sm:tw-p-6">
            <TransitionChild
              as={Fragment}
              enter="tw-transform tw-transition tw-duration-200 tw-ease-out motion-reduce:tw-transition-none"
              enterFrom="tw-translate-y-4 tw-opacity-0 sm:tw-translate-y-0 sm:tw-scale-95"
              enterTo="tw-translate-y-0 tw-opacity-100 sm:tw-scale-100"
              leave="tw-transform tw-transition tw-duration-150 tw-ease-in motion-reduce:tw-transition-none"
              leaveFrom="tw-translate-y-0 tw-opacity-100 sm:tw-scale-100"
              leaveTo="tw-translate-y-4 tw-opacity-0 sm:tw-translate-y-0 sm:tw-scale-95"
            >
              <DialogPanel className="tw-relative tw-w-full tw-transform tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-5 tw-text-left tw-shadow-2xl tw-shadow-black/30 sm:tw-max-w-lg sm:tw-p-6">
                <div className="tw-flex tw-items-start tw-gap-3 tw-pr-12 sm:tw-gap-4">
                  <span className="tw-inline-flex tw-size-10 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-red/10 tw-bg-red/10">
                    <svg
                      className="tw-size-5 tw-flex-shrink-0 tw-text-red"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M16 6V5.2C16 4.0799 16 3.51984 15.782 3.09202C15.5903 2.71569 15.2843 2.40973 14.908 2.21799C14.4802 2 13.9201 2 12.8 2H11.2C10.0799 2 9.51984 2 9.09202 2.21799C8.71569 2.40973 8.40973 2.71569 8.21799 3.09202C8 3.51984 8 4.0799 8 5.2V6M10 11.5V16.5M14 11.5V16.5M3 6H21M19 6V17.2C19 18.8802 19 19.7202 18.673 20.362C18.3854 20.9265 17.9265 21.3854 17.362 21.673C16.7202 22 15.8802 22 14.2 22H9.8C8.11984 22 7.27976 22 6.63803 21.673C6.07354 21.3854 5.6146 20.9265 5.32698 20.362C5 19.7202 5 18.8802 5 17.2V6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div className="tw-min-w-0 tw-flex-1">
                    <DialogTitle className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-50">
                      {t(locale, copy.title)}
                    </DialogTitle>
                    <Description className="tw-mb-0 tw-mt-1 tw-text-pretty tw-text-sm tw-leading-5 tw-text-iron-400">
                      {t(locale, copy.description)}
                    </Description>
                  </div>
                  <div className="tw-absolute tw-right-5 tw-top-5 sm:tw-right-6 sm:tw-top-6">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={mutating}
                      className="tw-flex tw-size-10 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-iron-950 tw-p-2 tw-text-iron-400 tw-transition tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 desktop-hover:hover:tw-text-iron-50"
                    >
                      <span className="tw-sr-only tw-text-sm">
                        {t(locale, "common.close")}
                      </span>
                      <svg
                        className="tw-h-6 tw-w-6"
                        aria-hidden="true"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="1.5"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="tw-mt-6">
                  <div className="tw-gap-x-3 sm:tw-flex sm:tw-flex-row-reverse">
                    <Button
                      onClick={onDelete}
                      loading={mutating}
                      variant="destructive"
                      size="md"
                      fullWidth
                      hideChildrenWhenLoading
                      className="sm:tw-w-auto"
                    >
                      {t(locale, copy.action)}
                    </Button>
                    <Button
                      data-autofocus
                      disabled={mutating}
                      onClick={closeModal}
                      variant="secondary"
                      size="md"
                      fullWidth
                      className="tw-mt-3 sm:tw-mt-0 sm:tw-w-auto"
                    >
                      {t(locale, "common.cancel")}
                    </Button>
                  </div>
                </div>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>,
    document.body
  );
}
