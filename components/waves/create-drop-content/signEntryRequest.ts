import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { useDropSignature } from "@/hooks/drops/useDropSignature";
import type { SupportedLocale } from "@/i18n/locales";
import { useCallback } from "react";
import { chainEntryMaySign } from "./chainEntryMaySign";

interface EntrySigning {
  readonly signDrop: ReturnType<typeof useDropSignature>["signDrop"];
  /** Whether the entry goes to the 6529 Network (`useChainWavesActive`). */
  readonly toChain: boolean;
  readonly locale: SupportedLocale;
  readonly setToast: (toast: AppToastInput) => void;
}

type SignedRequest = Promise<ApiCreateDropRequest | null>;

/**
 * An entry's request with the author's signature, or null when it isn't
 * signed: the 6529 Network check held it (`chainEntryMaySign`, before the
 * wallet signs anything or the terms dialog opens), or the author declined.
 * With terms, the terms dialog signs; without, the wallet signs at once.
 */
export async function signEntryRequest(
  requestBody: ApiCreateDropRequest,
  terms: string | null | undefined,
  { signDrop, toChain, locale, setToast }: EntrySigning
): SignedRequest {
  if (!(await chainEntryMaySign({ toChain, locale, setToast }))) {
    return null;
  }

  if (!terms) {
    const { success, signature, signatureMessage } = await signDrop({
      drop: requestBody,
      termsOfService: null,
    });
    if (!success || !signature) {
      return null;
    }
    return {
      ...requestBody,
      signature,
      ...(signatureMessage ? { signature_message: signatureMessage } : {}),
    };
  }

  // The terms dialog is shown through a global event, and signs there.
  return new Promise<ApiCreateDropRequest | null>((resolve) => {
    const onComplete = (result: {
      success: boolean;
      signature?: string | undefined;
      signatureMessage?: string | undefined;
    }) => {
      if (!result.success || !result.signature) {
        resolve(null);
        return;
      }
      resolve({
        ...requestBody,
        signature: result.signature,
        ...(result.signatureMessage
          ? { signature_message: result.signatureMessage }
          : {}),
      });
    };
    document.dispatchEvent(
      new CustomEvent("showTermsModal", {
        detail: { drop: requestBody, termsOfService: terms, onComplete },
      })
    );
  });
}

/**
 * The curation and quorum composers' signing step: a chat drop, a native
 * competition's entry (`unsigned`) and an entry in a wave that asks for no
 * signature go as they are; any other entry is signed (`signEntryRequest`).
 */
export function useEntryRequestSigner({
  participation,
  unsigned,
  signDrop,
  toChain,
  locale,
  setToast,
}: EntrySigning & {
  readonly participation: Pick<
    ApiWave["participation"],
    "signature_required" | "terms"
  >;
  readonly unsigned: boolean;
}): (requestBody: ApiCreateDropRequest) => SignedRequest {
  const { signature_required: signatureRequired, terms } = participation;
  return useCallback(
    async (requestBody: ApiCreateDropRequest): SignedRequest => {
      if (
        requestBody.drop_type === ApiDropType.Chat ||
        unsigned ||
        !signatureRequired
      ) {
        return requestBody;
      }
      return signEntryRequest(requestBody, terms, {
        signDrop,
        toChain,
        locale,
        setToast,
      });
    },
    [unsigned, signatureRequired, terms, signDrop, toChain, locale, setToast]
  );
}
