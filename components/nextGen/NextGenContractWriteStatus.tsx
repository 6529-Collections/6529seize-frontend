"use client";
import { t as translateUi } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/nextgen-gallery";
import "@/i18n/namespaces/nextgen-actions";

import { NULL_MERKLE } from "@/constants/constants";
import { areEqualAddresses, getTransactionLink } from "@/helpers/Helpers";
import { localizeSanitizedError } from "@/i18n/localizeSanitizedError";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";
import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useWaitForTransactionReceipt } from "wagmi";
import DotLoader from "../dotLoader/DotLoader";
import { NEXTGEN_CHAIN_ID } from "./nextgen_contracts";

const TRANSFER_EVENT =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

interface Props {
  hash?: `0x${string}` | undefined;
  isLoading: boolean;
  error: unknown;
  onSuccess?: (() => void) | undefined;
}

export default function NextGenContractWriteStatus(props: Readonly<Props>) {
  const locale = useBrowserLocale();

  const waitContractWrite = useWaitForTransactionReceipt({
    confirmations: 1,
    hash: props.hash,
  });

  const [mintedTokens, setMintedTokens] = useState<number[]>([]);

  useEffect(() => {
    if (waitContractWrite.data) {
      const tokenIds: number[] = [];
      waitContractWrite.data.logs.forEach((l) => {
        if (
          areEqualAddresses(l.topics[0], TRANSFER_EVENT) &&
          areEqualAddresses(l.topics[1], NULL_MERKLE)
        ) {
          const tokenIdHex = l.topics[3];
          if (tokenIdHex) {
            tokenIds.push(parseInt(tokenIdHex, 16));
          }
        }
      });
      setMintedTokens(tokenIds);
    }
  }, [waitContractWrite.data]);

  useEffect(() => {
    if (props.isLoading) {
      setMintedTokens([]);
    }
  }, [props.isLoading]);

  useEffect(() => {
    if (waitContractWrite.isSuccess && props.onSuccess) {
      props.onSuccess();
    }
  }, [waitContractWrite.isSuccess]);

  function getError(): ReactNode {
    const error = props.error as
      | { shortMessage?: unknown; details?: unknown; message?: unknown }
      | null
      | undefined;
    const message = [error?.shortMessage, error?.details, error?.message].find(
      (value) => typeof value === "string" && value.trim() !== ""
    );
    return localizeSanitizedError(
      locale,
      sanitizeErrorForUser(message ?? props.error)
    );
  }

  function getStatusMessage() {
    if (waitContractWrite.isLoading) {
      return translateUi(locale, "nextgenActions.transaction.submitted");
    } else if (waitContractWrite.isSuccess) {
      return translateUi(locale, "nextgenActions.transaction.successful");
    } else {
      return translateUi(locale, "nextgenActions.transaction.failed");
    }
  }

  return (
    <>
      {props.isLoading && (
        <span>
          {translateUi(locale, "nextgenActions.transaction.submitting")}{" "}
          <DotLoader />
          <br />
          {translateUi(locale, "theMemes.mint.transaction.confirmWallet")}
        </span>
      )}
      {props.error && <span className="tw-text-error">{getError()}</span>}
      {!props.isLoading && props.hash && (
        <span>
          {getStatusMessage()}{" "}
          <Link
            href={getTransactionLink(NEXTGEN_CHAIN_ID, props.hash)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {translateUi(locale, "nextgenGallery.viewContractTransaction")}
          </Link>
          {waitContractWrite.isLoading && (
            <>
              <br />
              {translateUi(locale, "nextgenActions.transaction.waiting")}{" "}
              <DotLoader />
            </>
          )}
        </span>
      )}
      {!props.isLoading && mintedTokens.length > 0 && (
        <div className="tw-pt-2">
          {translateUi(
            locale,
            mintedTokens.length > 1
              ? "nextgenActions.transaction.tokensMinted"
              : "nextgenActions.transaction.tokenMinted"
          )}{" "}
          <ul>
            {mintedTokens.map((t) => (
              <li key={`minted-token-${t}`}>
                <Link
                  href={`/nextgen/token/${t}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  #{t}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
