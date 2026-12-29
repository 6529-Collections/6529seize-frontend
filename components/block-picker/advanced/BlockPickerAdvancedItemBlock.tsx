"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";
import Link from "next/link";
import { faCopy } from "@fortawesome/free-regular-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import { useCopyToClipboard } from "react-use";

export default function BlockPickerAdvancedItemBlock({
  block,
  blockParts,
}: {
  readonly block: number;
  readonly blockParts: number;
}) {
  const number = block.toString();
  const match = blockParts.toString();
  const regex = new RegExp(match, "g");

  const parts = [];
  let lastIndex = 0;
  let matchIndex;
  while ((matchIndex = regex.exec(number)) !== null) {
    const matchStart = matchIndex.index;
    const matchEnd = matchIndex.index + matchIndex[0].length;
    if (matchStart > lastIndex) {
      parts.push(number.substring(lastIndex, matchStart));
    }
    parts.push(
      <span key={matchStart} className="tw-text-error">
        {number.substring(matchStart, matchEnd)}
      </span>
    );
    lastIndex = matchEnd;
  }
  if (lastIndex < number.length) {
    parts.push(number.substring(lastIndex));
  }

  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copyState, copy] = useCopyToClipboard();
  const locale = useBrowserLocale();

  const handleCopy = () => {
    copy(number);
    setCopied(true);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => setCopied(false), 1000);
  };

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);
  const showConfirmation =
    copied && !copyState.error && copyState.noUserInteraction;
  return (
    <div className="tw-flex tw-items-center tw-gap-2">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={t(locale, "tools.blockFinder.copyBlock", { block: number })}
        className="tw-inline-flex tw-size-9 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-text-iron-300 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
      >
        <FontAwesomeIcon
          icon={faCopy}
          aria-hidden="true"
          className="tw-h-5 tw-w-5"
        />
      </button>
      <output
        aria-live="polite"
        aria-atomic="true"
        className="tw-text-iron-100"
      >
        {showConfirmation ? t(locale, "tools.blockFinder.copied") : null}
      </output>
      {!showConfirmation && (
        <BlockPickerAdvancedItemBlockLink block={block} blockParts={parts} />
      )}
    </div>
  );
}

export function BlockPickerAdvancedItemBlockLink({
  block,
  blockParts,
}: {
  readonly block: number;
  readonly blockParts: (string | React.JSX.Element)[];
}) {
  return (
    <Link
      className="tw-text-iron-100 tw-underline tw-underline-offset-2 tw-transition tw-duration-300 tw-ease-out"
      href={`https://etherscan.io/block/countdown/${block}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {blockParts}
    </Link>
  );
}
