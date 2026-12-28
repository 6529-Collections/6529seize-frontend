"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { useRef, useState } from "react";
import { t } from "@/i18n/messages";
import {
  checkSignedStatement,
  type SignatureCheck,
  type SignedText,
} from "./signedStatementCheck";
import { QUIET_BUTTON } from "./styles";

type VerifyState =
  | { readonly kind: "idle" }
  | { readonly kind: "checking" }
  | SignatureCheck;

const TONE: Readonly<Record<VerifyState["kind"], string>> = {
  idle: "tw-text-iron-300",
  checking: "tw-text-iron-300",
  match: "tw-text-success",
  mismatch: "tw-text-error",
  error: "tw-text-error",
};

/** The result of a check as one plain sentence. */
function signatureCheckText(
  check: SignatureCheck,
  signerName: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (check.kind) {
    case "match":
      return t(locale, "museum.catalogue.shell.statement.match", {
        signer: signerName,
      });
    case "mismatch":
      return t(locale, "museum.catalogue.shell.statement.mismatch", {
        recovered: check.recovered,
      });
    case "error":
      return t(locale, "museum.catalogue.shell.statement.failed");
  }
}

function stateText(
  state: VerifyState,
  signerName: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (state.kind === "idle") return "";
  if (state.kind === "checking") {
    return t(locale, "museum.catalogue.shell.statement.checking");
  }
  return signatureCheckText(state, signerName, locale);
}

interface SignedStatementVerifyProps extends SignedText {
  /** The signer as the result names it: the first ENS name, else the address. */
  readonly signerName: string;
}

/**
 * Verify signature: recovers the signing address in the browser and says
 * whether it is the signer the record names. Makes no network request.
 */
export function SignedStatementVerify({
  message,
  signature,
  signer,
  signerName,
}: SignedStatementVerifyProps) {
  const locale = useBrowserLocale();

  const [state, setState] = useState<VerifyState>({ kind: "idle" });
  const running = useRef(false);

  const verify = async () => {
    if (running.current) return;
    running.current = true;
    setState({ kind: "checking" });
    const result = await checkSignedStatement({ message, signature, signer });
    running.current = false;
    setState(result);
  };

  const text = stateText(state, signerName, locale);
  const tone = TONE[state.kind];

  return (
    <div className="tw-flex tw-flex-col tw-items-start tw-gap-3 sm:tw-flex-row sm:tw-items-center sm:tw-gap-4">
      <button
        type="button"
        onClick={verify}
        disabled={state.kind === "checking"}
        className={`${QUIET_BUTTON} tw-shrink-0 tw-cursor-pointer tw-px-4`}
      >
        {t(locale, "museum.catalogue.shell.statement.verify")}
      </button>
      <p
        role="status"
        aria-live="polite"
        className={`tw-m-0 tw-flex tw-min-w-0 tw-items-start tw-gap-2 tw-break-words tw-text-sm tw-leading-6 ${tone}`}
      >
        {state.kind === "match" ? (
          <CheckCircleIcon
            aria-hidden="true"
            className="tw-mt-0.5 tw-h-5 tw-w-5 tw-shrink-0"
          />
        ) : null}
        {state.kind === "mismatch" || state.kind === "error" ? (
          <XCircleIcon
            aria-hidden="true"
            className="tw-mt-0.5 tw-h-5 tw-w-5 tw-shrink-0"
          />
        ) : null}
        <span className="tw-min-w-0">{text}</span>
      </p>
    </div>
  );
}
