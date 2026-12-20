"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-drop-controls";

import { useState, useContext } from "react";
import { useSignMessage, useSignTypedData } from "wagmi";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { DropHasher } from "@/utils/drop-hasher";
import { AuthContext } from "@/components/auth/Auth";
import {
  buildDropSignatureMessage,
  isStructuredSignaturesEnabled,
} from "@/services/wallet-signatures/structured-wallet-signatures";
import { buildDropSignatureContext } from "@/lib/desktop/walletRequestContext";
import { rememberWalletRequestContext } from "@/services/desktop/walletRequestContexts";
import {
  buildMemesSubmissionTypedData,
  type MemesSigningWave,
  type MemesSubmissionTypedData,
} from "@/services/wallet-signatures/memes-submission-signature";

const DROP_SIGNATURE_FAILED_MESSAGE =
  "Signature failed. Make sure your wallet is connected and unlocked, and that you are using the wallet linked to your 6529 account. If it still fails, log out of 6529 and log back in, then try again.";

/**
 * Hook for hashing drop data and requesting user signature
 * @returns Object with signDrop function and loading state
 */
export const useDropSignature = () => {
  const locale = useBrowserLocale();

  const [isLoading, setIsLoading] = useState(false);
  const signMessage = useSignMessage();
  const signTypedData = useSignTypedData();
  const { setToast } = useContext(AuthContext);

  /**
   * Hashes drop data and requests user signature
   * @param params - Object containing drop request and terms of service
   * @returns Object with success status and signature if successful
   */
  const signDrop = async ({
    drop,
    termsOfService,
    memesWave,
  }: {
    drop: ApiCreateDropRequest;
    termsOfService: string | null;
    memesWave?: MemesSigningWave;
  }): Promise<{
    success: boolean;
    signature?: string | undefined;
    signatureMessage?: string | undefined;
  }> => {
    try {
      setIsLoading(true);

      const dropHasher = new DropHasher();
      const hash = dropHasher.hash({
        drop,
        termsOfService,
      });
      if (isStructuredSignaturesEnabled() && !drop.signer_address) {
        setToast({
          message: DROP_SIGNATURE_FAILED_MESSAGE,
          type: "error",
        });
        return { success: false };
      }
      const typedData = memesWave
        ? buildMemesSubmissionTypedData({
            drop,
            termsOfService,
            wave: memesWave,
          })
        : null;
      let structuredMessage: string | null = null;
      if (typedData) {
        structuredMessage = JSON.stringify(typedData);
      } else if (isStructuredSignaturesEnabled() && drop.signer_address) {
        structuredMessage = buildDropSignatureMessage({
          address: drop.signer_address,
          drop,
          termsOfService,
        }).message;
        // 6529 Desktop: lets the browser page show what the hash covers.
        rememberWalletRequestContext(structuredMessage, () =>
          buildDropSignatureContext({ drop, termsOfService })
        );
      }

      const clientSignature = await getSignature({
        message: structuredMessage ?? hash,
        typedData,
      });

      if (clientSignature.userRejected) {
        setToast({
          message: t(locale, "waveDropControls.signatureRequestCanceled"),
          type: "error",
        });
        return { success: false };
      }

      if (!clientSignature.signature) {
        setToast({
          message: DROP_SIGNATURE_FAILED_MESSAGE,
          type: "error",
        });
        return { success: false };
      }

      return {
        success: true,
        signature: clientSignature.signature,
        ...(structuredMessage ? { signatureMessage: structuredMessage } : {}),
      };
    } catch (error) {
      setToast({
        type: "error",
        title: t(locale, "waveDropControls.errorSignDrop"),
        description: t(locale, "waveDropControls.walletCheckTryAgain"),
        details: getToastErrorDetails(error),
      });
      return { success: false };
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Helper function to sign a message
   * @param params - Object containing the message to sign
   * @returns Object with signature and user rejection status
   */
  const getSignature = async ({
    message,
    typedData,
  }: {
    message: string;
    typedData: MemesSubmissionTypedData | null;
  }): Promise<{
    signature: string | null;
    userRejected: boolean;
  }> => {
    try {
      // Preserve the connector's account object so App Wallets sign locally.
      // The API checks the signed Wallet field against the request's signer.
      const signedMessage = typedData
        ? await signTypedData.signTypedDataAsync({
            ...typedData,
            // viem supplies EIP712Domain from the domain; the API envelope
            // retains its explicit schema for strict server verification.
            types: {
              MemeCardSubmission: typedData.types.MemeCardSubmission,
              SubmissionVerification: typedData.types.SubmissionVerification,
            },
          })
        : await signMessage.signMessageAsync({ message });
      return {
        signature: signedMessage,
        userRejected: false,
      };
    } catch (e) {
      return {
        signature: null,
        userRejected: isUserRejectedSigningError(e),
      };
    }
  };

  return {
    signDrop,
    isLoading,
  };
};
