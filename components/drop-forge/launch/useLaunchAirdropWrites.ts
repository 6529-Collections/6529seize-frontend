import { useCallback } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import { getLaunchActionLabel } from "./launch-action-label";
import type { LaunchClaimState } from "./useLaunchClaimState";
import type { UseLaunchClaimWritesParams } from "./useLaunchClaimWrites";
import { getDropForgeManualAction } from "@/services/api/drop-forge-api";
import { getAirdropWritePayload } from "./launchClaimHelpers";
import {
  MANIFOLD_LAZY_CLAIM_CONTRACT,
  RESEARCH_AIRDROP_ADDRESS,
} from "@/constants/constants";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import { MEMES_MANIFOLD_PROXY_ABI } from "@/abis/abis";
import { getErrorMessage } from "./drop-forge-launch-claim-page-client.helpers";

type AirdropActionLabel =
  | "Airdrop Artist"
  | "Airdrop Team"
  | "Airdrop Network Museum"
  | "Airdrop Subscriptions"
  | "Airdrop to Research";

type Params = Pick<
  UseLaunchClaimWritesParams,
  | "isInitialized"
  | "setToast"
  | "claimWrite"
  | "executeAirdrop"
  | "forgeMintingChain"
  | "forgeMintingContract"
  | "claimId"
  | "runConnectedAction"
  | "researchAirdropCount"
> &
  Pick<LaunchClaimState, "setClaimTxModal"> & {
    setPendingAirdrop: (action: string | null) => void;
  };

export function useLaunchAirdropWrites({
  isInitialized,
  setToast,
  claimWrite,
  executeAirdrop,
  setPendingAirdrop,
  setClaimTxModal,
  forgeMintingChain,
  forgeMintingContract,
  claimId,
  runConnectedAction,
  researchAirdropCount,
}: Readonly<Params>) {
  const locale = useBrowserLocale();
  const runAirdropWrite = useCallback(
    ({
      entries,
      actionLabel,
      mintingClaimAction,
      manualCategory,
    }: {
      entries: Array<Partial<PhaseAirdrop>> | null;
      actionLabel: AirdropActionLabel;
      mintingClaimAction?: string | null;
      manualCategory?: string;
    }) => {
      if (!isInitialized) {
        setToast({
          message: t(locale, "dropForge.feedback.initializeFirst"),
          type: "error",
        });
        return;
      }

      if (!entries || entries.length === 0) {
        setToast({
          message: t(locale, "dropForge.feedback.noRecipients", {
            action: getLaunchActionLabel(locale, actionLabel),
          }),
          type: "error",
        });
        return;
      }

      runConnectedAction(() => {
        const payload = getAirdropWritePayload(entries);
        if (!payload) {
          setToast({
            message: t(locale, "dropForge.feedback.invalidRecipients", {
              action: getLaunchActionLabel(locale, actionLabel),
            }),
            type: "error",
          });
          return;
        }
        const { recipients, amounts, airdrop } = payload;
        const action = getDropForgeManualAction(manualCategory ?? actionLabel);
        if (action === undefined) {
          setToast({
            message: t(locale, "dropForge.feedback.selectAirdropPhase"),
            type: "error",
          });
          return;
        }
        setClaimTxModal({ status: "confirm_wallet", actionLabel, airdrop });
        const send = async () => {
          try {
            await executeAirdrop(
              {
                action,
                recipients: recipients.map((wallet, index) => ({
                  wallet,
                  amount: Number(amounts[index]),
                })),
              },
              () => {
                setPendingAirdrop(mintingClaimAction ?? null);
                return claimWrite.writeContractAsync({
                  address: MANIFOLD_LAZY_CLAIM_CONTRACT as `0x${string}`,
                  abi: MEMES_MANIFOLD_PROXY_ABI,
                  chainId: forgeMintingChain.id,
                  functionName: "airdrop",
                  args: [
                    forgeMintingContract,
                    BigInt(claimId),
                    recipients,
                    amounts,
                  ],
                });
              }
            );
          } catch (error) {
            setClaimTxModal({
              status: "error",
              message: getErrorMessage(
                error,
                t(locale, "dropForge.feedback.submissionFailed")
              ),
              actionLabel,
              airdrop,
            });
          }
        };
        void send();
      });
    },
    [
      locale,
      isInitialized,
      setToast,
      claimWrite,
      executeAirdrop,
      setPendingAirdrop,
      setClaimTxModal,
      forgeMintingChain.id,
      forgeMintingContract,
      claimId,
      runConnectedAction,
    ]
  );
  const runResearchAirdropWrite = useCallback(
    (mintingClaimAction: string | null) => {
      if (!isInitialized) {
        setToast({
          message: t(locale, "dropForge.feedback.initializeFirst"),
          type: "error",
        });
        return;
      }
      if (researchAirdropCount <= 0) {
        setToast({
          message: t(locale, "dropForge.feedback.noResearch"),
          type: "error",
        });
        return;
      }

      runAirdropWrite({
        entries: [
          { wallet: RESEARCH_AIRDROP_ADDRESS, amount: researchAirdropCount },
        ],
        actionLabel: "Airdrop to Research",
        mintingClaimAction,
      });
    },
    [locale, isInitialized, researchAirdropCount, runAirdropWrite, setToast]
  );
  return { runAirdropWrite, runResearchAirdropWrite };
}
