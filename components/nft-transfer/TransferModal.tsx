"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useTransfer } from "./TransferState";

import type { CommunityMemberMinimal } from "@/entities/IProfile";
import "@/i18n/namespaces/art-browse";
import "@/i18n/namespaces/collect";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/transfer";
import { t as translate } from "@/i18n/messages";
import { ContractType } from "@/types/enums";
import { formatList } from "@/i18n/format";
import { formatCopies } from "./TransferReceipt";
import { textDirection } from "@/i18n/direction";
import { trapTabFocus } from "@/components/utils/modal/focusTrap";
import { createPortal } from "react-dom";
import {
  isAddress,
  type Address,
  type PublicClient,
  type WalletClient,
  type WriteContractParameters,
} from "viem";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useWalletClient,
} from "wagmi";
import { canForwardTransfer } from "@/lib/desktop/wallet-transactions/transfers";
import {
  anyTxsPending,
  BodyByFlow,
  FlowTitle,
  FooterActions,
  HeaderRight,
} from "./TransferModal.view";
import type {
  FlowState,
  TxEntry,
  TransferArtwork,
} from "./TransferModal.types";
import { ERC1155_TRANSFER_ABI, ERC721_TRANSFER_ABI } from "./transfer-abis";

const MANIFOLD_CORE_ABI = [
  {
    type: "function",
    name: "tokenExtension",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ type: "address" }],
  },
] as const;

type TxItem = {
  artwork: TransferArtwork;
  key: string;
  tokenId: bigint;
  qty: bigint;
  contractType: ContractType;
  contract: Address;
};

type WalletClientWithWrite = {
  writeContract: (req: WriteContractParameters) => Promise<`0x${string}`>;
};

const waitForPaint = async () => {
  if (!globalThis.window) return;
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
};

function hasWriteContract(
  client: WalletClient | undefined
): client is WalletClient & WalletClientWithWrite {
  return !!client && typeof client.writeContract === "function";
}

interface TransferModalProps {
  readonly open: boolean;
  readonly onClose: (opts?: { completed?: boolean | undefined }) => void;
}

export default function TransferModal({ open, onClose }: TransferModalProps) {
  const hydrated = useHasHydrated();
  return open && hydrated ? <TransferDialog onClose={onClose} /> : null;
}

function TransferDialog({ onClose }: Pick<TransferModalProps, "onClose">) {
  const t = useTransfer();
  const locale = useBrowserLocale();
  const [selectedProfile, setSelectedProfile] =
    useState<CommunityMemberMinimal | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<string | null>(null);

  const leftListRef = useRef<HTMLUListElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [leftHasOverflow, setLeftHasOverflow] = useState(false);
  const [leftAtEnd, setLeftAtEnd] = useState(false);

  const [isClosing, setIsClosing] = useState(false);

  const [flow, setFlow] = useState<FlowState>("review");
  const [txs, setTxs] = useState<TxEntry[]>([]);

  const [preparing, setPreparing] = useState(false);
  const trxPending = preparing || (flow === "submission" && anyTxsPending(txs));

  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { address } = useAccount();
  const chainId = useChainId();
  // 6529 Desktop's browser-wallet forwarding sends allow-listed transfers.
  const forwardable = useMemo(
    () =>
      canForwardTransfer(
        chainId,
        Array.from(t.selected.values()).map((item) => ({
          contract: item.contract,
          tokenId: String(item.tokenId),
          erc1155: item.contractType === ContractType.ERC1155,
          quantity: Math.min(
            Math.max(1, item.qty ?? 1),
            Math.max(1, item.max ?? 1)
          ),
        })),
        { from: address ?? null, to: selectedWallet }
      ),
    [chainId, t.selected, address, selectedWallet]
  );

  const groupByContractAndOriginator = useCallback(
    async (publicClient: PublicClient, items: TxItem[]) => {
      const by = new Map<
        string,
        {
          contract: string;
          collection: string;
          originKey: string;
          is1155: boolean;
          items: TxItem[];
        }
      >();

      const getOriginKey = async (contract: Address, tokenId: bigint) => {
        try {
          const ext = (await publicClient.readContract({
            address: contract,
            abi: MANIFOLD_CORE_ABI,
            functionName: "tokenExtension",
            args: [tokenId],
          })) as Address;
          return `ext:${ext.toLowerCase()}`;
        } catch {
          // core-minted (no extension for token)
          return `core:${contract.toLowerCase()}`;
        }
      };

      for (const it of items) {
        const contract = (it.contract as string).toLowerCase();
        const is1155 = it.contractType === ContractType.ERC1155;

        let originKey = "erc721";
        if (is1155) {
          const id = BigInt(it.tokenId);
          originKey = await getOriginKey(contract as Address, id);
        }

        const key = `${contract}::${originKey}`;
        const existing = by.get(key);
        if (existing) {
          existing.items.push(it);
        } else {
          by.set(key, {
            contract,
            collection: it.key.split(":")[0]!,
            originKey,
            is1155,
            items: [it],
          });
        }
      }

      return by;
    },
    []
  );

  // Capture the trigger before moving focus into the transfer dialog.
  useEffect(() => {
    const trigger = document.activeElement;
    dialogRef.current?.querySelector("input")?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);

  const items = useMemo(
    () =>
      Array.from(t.selected.values()).map((it) => ({
        ...it,
        qty: Math.min(Math.max(1, it.qty ?? 1), Math.max(1, it.max ?? 1)),
      })),
    [t.selected]
  );

  useEffect(() => {
    const hasOverflow = (el: HTMLElement | null) =>
      !!el && el.scrollHeight > el.clientHeight;

    const check = () => {
      setLeftHasOverflow(hasOverflow(leftListRef.current));

      const nearBottom = (el: HTMLElement | null) => {
        if (!el) return false;
        const threshold = 4;
        return el.scrollTop + el.clientHeight >= el.scrollHeight - threshold;
      };

      setLeftAtEnd(nearBottom(leftListRef.current));
    };

    check();
    globalThis.addEventListener("resize", check);

    const leftEl = leftListRef.current;

    const onScrollLeft = () => {
      const el = leftListRef.current;
      if (!el) return;
      const threshold = 4;
      setLeftAtEnd(
        el.scrollTop + el.clientHeight >= el.scrollHeight - threshold
      );
    };

    leftEl?.addEventListener("scroll", onScrollLeft, { passive: true });

    return () => {
      globalThis.removeEventListener("resize", check);
      leftEl?.removeEventListener("scroll", onScrollLeft);
    };
  }, [items]);

  const totalUnits = t.totalQty;
  const canConfirm = !isClosing && Boolean(selectedWallet) && totalUnits > 0;

  const handleClose = useCallback(() => {
    if (trxPending) return;
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      onClose({
        completed:
          flow !== "review" &&
          txs.length > 0 &&
          !txs.every((t) => t.state === "error"),
      });
    }, 150);
  }, [isClosing, onClose, flow, trxPending, txs]);

  const handleConfirm = useCallback(async () => {
    if (!publicClient || !address) {
      setTxs([
        {
          id: "init",
          originKey: "init",
          label: translate(locale, "artBrowse.transferError.client"),
          state: "error",
          error: translate(locale, "artBrowse.transferError.reconnectClient"),
        },
      ]);
      setFlow("submission");
      return;
    }

    // Keep the reviewed destination fixed while the extension reads are in flight.
    setPreparing(true);
    let byContract: Awaited<ReturnType<typeof groupByContractAndOriginator>>;
    try {
      const selItems: TxItem[] = items.map((it) => ({
        artwork: {
          key: it.key,
          qty: it.qty,
          title: it.title,
          thumbUrl: it.thumbUrl,
        },
        contract: it.contract as Address,
        tokenId: BigInt(it.tokenId),
        qty: BigInt(it.qty),
        key: it.key,
        contractType: it.contractType,
      }));

      byContract = await groupByContractAndOriginator(publicClient, selItems);
    } catch (error) {
      // Avoid recording addresses, request details or wallet-provider messages.
      console.error(
        "NFT transfer preparation failed",
        error instanceof Error ? error.name : typeof error
      );
      setTxs([
        {
          id: "init",
          originKey: "init",
          label: translate(locale, "transfer.modal.reviewTitle"),
          artworks: items,
          state: "error",
          error: translate(locale, "collect.trade.preflightFailed"),
        },
      ]);
      setFlow("submission");
      return;
    } finally {
      setPreparing(false);
    }
    for (const value of Array.from(byContract.values())) {
      value.items.sort((a, b) =>
        a.tokenId.toString().localeCompare(b.tokenId.toString())
      );
    }

    const initial: TxEntry[] = [];
    for (const [
      key,
      { collection, originKey, contract, is1155, items: citems },
    ] of Array.from(byContract.entries())) {
      if (is1155) {
        const itemsLabel = formatList(
          locale,
          citems.map(
            (item) =>
              `#${item.tokenId.toString()} (${formatCopies(locale, item.artwork.qty)})`
          )
        );
        initial.push({
          id: `${key}-batch`,
          artworks: citems.map((item) => item.artwork),
          originKey,
          label: `${collection} ${itemsLabel}`,
          state: "pending",
        });
      } else {
        for (const x of citems) {
          initial.push({
            id: `${contract}-${x.tokenId.toString()}`,
            artworks: [x.artwork],
            originKey,
            label: `${collection} #${x.tokenId.toString()}`,
            state: "pending",
          });
        }
      }
    }
    setTxs(initial);
    setFlow("submission");

    if (!walletClient) {
      setTxs([
        {
          id: "init",
          originKey: "init",
          label: translate(locale, "artBrowse.transferError.wallet"),
          state: "error",
          error: translate(locale, "artBrowse.transferError.reconnectWallet"),
        },
      ]);
      return;
    }

    if (!selectedWallet || !isAddress(selectedWallet)) {
      setTxs([
        {
          id: "init",
          originKey: "init",
          label: translate(locale, "artBrowse.transferError.destination"),
          state: "error",
          error: translate(locale, "artBrowse.transferError.chooseWallet"),
        },
      ]);
      return;
    }

    if (!hasWriteContract(walletClient)) {
      setTxs([
        {
          id: "init",
          originKey: "init",
          label: translate(locale, "artBrowse.transferError.wallet"),
          state: "error",
          error: translate(locale, "artBrowse.transferError.unsupported", {
            method: "writeContract",
          }),
        },
      ]);
      return;
    }

    const destinationWallet = selectedWallet as Address;
    const write = walletClient.writeContract;

    for (const [key, { contract, is1155, items: citems }] of Array.from(
      byContract.entries()
    )) {
      if (is1155) {
        // Try batch
        try {
          const ids = citems.map((x: TxItem) => x.tokenId);
          const amts = citems.map((x: TxItem) => x.qty);
          const { request } = await publicClient.simulateContract({
            account: address,
            address: contract as Address,
            abi: ERC1155_TRANSFER_ABI,
            functionName: "safeBatchTransferFrom",
            args: [address as Address, destinationWallet, ids, amts, "0x"],
          });

          setTxs((prev) =>
            prev.map((e) =>
              e.id === `${key}-batch` ? { ...e, state: "awaiting_approval" } : e
            )
          );

          const hash = await write(request);
          setTxs((prev) =>
            prev.map((e) =>
              e.id === `${key}-batch` ? { ...e, state: "submitted", hash } : e
            )
          );
          await waitForPaint();
          const receipt = await publicClient.waitForTransactionReceipt({
            hash,
          });
          setTxs((prev) =>
            prev.map((e) =>
              e.id === `${key}-batch`
                ? {
                    ...e,
                    state: receipt.status === "success" ? "success" : "error",
                  }
                : e
            )
          );
          await waitForPaint();
        } catch (e) {
          console.error("Error in batch 1155 transfer", e);
          const record = e as {
            details?: unknown;
            shortMessage?: unknown;
            message?: unknown;
          } | null;
          setTxs((prev) =>
            prev.map((te) =>
              te.id === `${key}-batch`
                ? {
                    ...te,
                    state: "error",
                    error: String(
                      record?.details ??
                        (record?.shortMessage || record?.message || e)
                    ),
                  }
                : te
            )
          );
        }
      } else {
        // ERC721 one by one
        for (const x of citems) {
          const tid = `${contract}-${x.tokenId.toString()}`;
          try {
            const { request } = await publicClient.simulateContract({
              account: address,
              address: contract as Address,
              abi: ERC721_TRANSFER_ABI,
              functionName: "safeTransferFrom",
              args: [address as Address, destinationWallet, x.tokenId],
            });

            setTxs((prev) =>
              prev.map((te) =>
                te.id === tid ? { ...te, state: "awaiting_approval" } : te
              )
            );

            try {
              const hash = await write(request);
              setTxs((prev) =>
                prev.map((te) =>
                  te.id === tid ? { ...te, state: "submitted", hash } : te
                )
              );
              await waitForPaint();
              const receipt = await publicClient.waitForTransactionReceipt({
                hash,
              });
              setTxs((prev) =>
                prev.map((te) =>
                  te.id === tid
                    ? {
                        ...te,
                        state:
                          receipt.status === "success" ? "success" : "error",
                      }
                    : te
                )
              );
              await waitForPaint();
            } catch (e) {
              console.error("Error in 721 transfer", e);
              const record = e as {
                shortMessage?: unknown;
                message?: unknown;
              } | null;
              setTxs((prev) =>
                prev.map((te) =>
                  te.id === tid
                    ? {
                        ...te,
                        state: "error",
                        error: String(
                          record?.shortMessage || record?.message || e
                        ),
                      }
                    : te
                )
              );
            }
          } catch (error) {
            const record = error as {
              shortMessage?: unknown;
              message?: unknown;
            } | null;
            setTxs((prev) =>
              prev.map((te) =>
                te.id === tid
                  ? {
                      ...te,
                      state: "error",
                      error: String(
                        record?.shortMessage || record?.message || error
                      ),
                    }
                  : te
              )
            );
          }
        }
      }
    }
  }, [
    locale,
    publicClient,
    address,
    items,
    selectedWallet,
    walletClient,
    groupByContractAndOriginator,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (dialog && e.target instanceof Node && dialog.contains(e.target)) {
        trapTabFocus(e, dialog);
      }
      if ((e.key === "Escape" || e.key === "Esc") && !trxPending) {
        e.preventDefault();
        handleClose();
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, [trxPending, handleClose]);

  useEffect(() => {
    if (document.activeElement === document.body) {
      dialogRef.current?.focus({ preventScroll: true });
    }
  }, [flow, selectedProfile, preparing]);

  const modalContent = (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      open
      lang={locale}
      dir={textDirection(locale)}
      aria-modal="true"
      aria-labelledby="transfer-title"
      aria-describedby="transfer-desc"
      onCancel={(e) => {
        e.preventDefault();
        if (!trxPending) handleClose();
      }}
      className={[
        "tw-fixed tw-inset-0 tw-z-[1000] tw-m-0 tw-flex tw-h-full tw-max-h-none tw-w-full tw-max-w-none tw-items-center tw-justify-center tw-border-0 tw-bg-black/60 tw-p-3 tw-backdrop-blur-sm",
        isClosing
          ? "tw-opacity-0 tw-transition-opacity tw-duration-150"
          : "tw-opacity-100 tw-transition-opacity tw-duration-150",
      ].join(" ")}
    >
      <div
        className={[
          "tw-flex tw-max-h-[calc(100dvh-1.5rem)] tw-w-full tw-max-w-lg tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-text-white tw-shadow-2xl",
          isClosing
            ? "tw-scale-95 tw-opacity-0 tw-transition-all tw-duration-150"
            : "tw-scale-100 tw-opacity-100 tw-transition-all tw-duration-150",
        ].join(" ")}
      >
        {/* header */}
        <div className="tw-flex tw-shrink-0 tw-items-center tw-justify-between tw-p-4 sm:tw-px-6 sm:tw-py-5">
          <div
            id="transfer-title"
            aria-live="polite"
            className="tw-min-w-0 tw-flex-1 tw-pe-2 tw-text-base tw-font-semibold sm:tw-text-xl"
          >
            <FlowTitle flow={flow} txs={txs} locale={locale} />
          </div>
          {!preparing && (
            <HeaderRight
              flow={flow}
              trxPending={trxPending}
              onClose={handleClose}
              locale={locale}
            />
          )}
        </div>
        <p id="transfer-desc" className="tw-sr-only">
          {translate(
            locale,
            flow === "review"
              ? "transfer.modal.description.review"
              : "transfer.modal.description.submission"
          )}
        </p>

        {/* body */}
        <div
          key={flow}
          className="tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain tw-px-4 tw-pb-1 sm:tw-px-6"
          inert={preparing}
        >
          <BodyByFlow
            flow={flow}
            open
            items={items}
            leftListRef={leftListRef}
            leftHasOverflow={leftHasOverflow}
            leftAtEnd={leftAtEnd}
            selectedProfile={selectedProfile}
            setSelectedProfile={setSelectedProfile}
            setSelectedWallet={setSelectedWallet}
            selectedWallet={selectedWallet}
            publicClient={publicClient}
            txs={txs}
            locale={locale}
          />

          {(flow === "review" ? Boolean(selectedWallet) : trxPending) && (
            <div className="tw-mt-3 tw-text-sm tw-font-medium tw-text-amber-300">
              <span>
                {translate(locale, "transfer.modal.warning.checkRecipient")}
              </span>{" "}
              <span>
                {translate(locale, "transfer.modal.warning.irreversible")}
              </span>
            </div>
          )}
        </div>
        <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-gap-3 tw-p-4 sm:tw-px-6 sm:tw-py-5">
          {preparing ? (
            <output className="tw-text-sm tw-text-iron-200">
              {translate(locale, "transfer.modal.processing")}
            </output>
          ) : (
            <FooterActions
              explorer={publicClient?.chain.blockExplorers?.default.url}
              flow={flow}
              canConfirm={canConfirm}
              forwardable={forwardable}
              onCancel={handleClose}
              onConfirm={handleConfirm}
              onClose={handleClose}
              txs={txs}
              locale={locale}
            />
          )}
        </div>
      </div>
    </dialog>
  );

  return createPortal(modalContent, document.body);
}
