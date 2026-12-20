"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import Button from "@/components/utils/button/Button";
import { useTitle } from "@/contexts/TitleContext";
import {
  faChevronDown,
  faChevronUp,
  faCopy,
} from "@fortawesome/free-solid-svg-icons";
import FontAwesomeSvgIcon from "@/components/common/icons/FontAwesomeSvgIcon";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useCopyToClipboard } from "react-use";

type ErrorComponentProps = {
  readonly stackTrace?: string | null | undefined;
  readonly digest?: string | null | undefined;
  readonly onReset?: (() => void) | undefined;
};

export default function ErrorComponent({
  stackTrace,
  digest,
  onReset,
}: ErrorComponentProps = {}) {
  const locale = useBrowserLocale();
  const { setTitle } = useTitle();
  const searchParams = useSearchParams();
  const [isStacktraceExpanded, setIsStacktraceExpanded] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const stacktraceContentId = useId();
  const detailsRef = useRef<HTMLElement>(null);
  const [, copyToClipboard] = useCopyToClipboard();

  useEffect(() => {
    setTitle(t(locale, "interface.errorPageTitle"));
  }, [locale, setTitle]);

  const stackTraceFromQuery = useMemo(() => {
    return searchParams?.get("stack") ?? "";
  }, [searchParams]);

  const resolvedStackTrace = stackTrace ?? stackTraceFromQuery;
  const resolvedStackTraceWithDigest = digest
    ? `${digest}\n\n${resolvedStackTrace}`
    : resolvedStackTrace;
  const hasStackTrace = Boolean(resolvedStackTrace);

  useEffect(() => {
    if (!isCopied) return;

    const timer = setTimeout(() => {
      setIsCopied(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const onCopy = (keyboard: boolean) => {
    copyToClipboard(resolvedStackTraceWithDigest);
    // Copy becomes disabled during feedback. Keep keyboard focus in the trace.
    if (keyboard) detailsRef.current?.focus();
    setIsCopied(true);
  };

  return (
    <section className="tw-flex tw-h-full tw-min-h-screen tw-w-full tw-items-center tw-justify-center">
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-2">
        <Image
          unoptimized
          priority
          loading="eager"
          width="0"
          height="0"
          style={{ height: "auto", width: "100px" }}
          src="/SummerGlasses.svg"
          alt=""
        />
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2">
          <h3 className="tw-text-2xl tw-font-semibold">
            {t(locale, "globalError.title")}
          </h3>
          <img
            src="/emojis/sgt_grimacing.webp"
            alt=""
            className="tw-h-8 tw-w-8"
          />
        </div>
        <p className="tw-text-center tw-font-medium tw-text-gray-200 md:tw-text-lg">
          {tRich(locale, "interface.errorPageHelp", {
            support: (
              <a
                key="support"
                className="tw-text-white tw-underline"
                href="mailto:support@6529.io"
              >
                support@6529.io
              </a>
            ),
          })}
        </p>

        {onReset && (
          <Button type="button" onClick={onReset} variant="primary" size="md">
            {t(locale, "globalError.actionTryAgain")}
          </Button>
        )}

        {(hasStackTrace || digest) && (
          <div className="tw-mt-4 tw-flex tw-w-full tw-max-w-4xl tw-flex-col tw-items-center tw-justify-center tw-gap-2 tw-px-4">
            <div
              className={`tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-2 ${
                isStacktraceExpanded
                  ? "tw-justify-between"
                  : "tw-justify-center"
              }`}
            >
              <button
                type="button"
                onClick={() => setIsStacktraceExpanded((prev) => !prev)}
                className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-border-none tw-bg-transparent tw-text-left tw-font-semibold"
                aria-expanded={isStacktraceExpanded}
                aria-controls={
                  isStacktraceExpanded ? stacktraceContentId : undefined
                }
              >
                <span>
                  {isStacktraceExpanded
                    ? t(locale, "interface.hideStacktraceAction")
                    : t(locale, "interface.showStacktraceAction")}
                </span>
                {isStacktraceExpanded ? (
                  <FontAwesomeSvgIcon icon={faChevronUp} />
                ) : (
                  <FontAwesomeSvgIcon icon={faChevronDown} />
                )}
              </button>
              {isStacktraceExpanded && (
                <Button
                  type="button"
                  onClick={(event) => onCopy(event.detail === 0)}
                  disabled={isCopied}
                  variant="primary"
                  size="sm"
                >
                  {isCopied
                    ? t(locale, "common.copied")
                    : t(locale, "common.copy")}{" "}
                  {!isCopied && <FontAwesomeSvgIcon icon={faCopy} />}
                </Button>
              )}
            </div>
            {isStacktraceExpanded && (
              <div className="tw-w-full tw-overflow-hidden motion-safe:tw-animate-fadeIn">
                <section
                  ref={detailsRef}
                  id={stacktraceContentId}
                  aria-label={t(locale, "globalError.detailsSummary")}
                  tabIndex={0}
                  className="tw-max-h-[16rem] tw-w-full tw-max-w-full tw-overflow-auto tw-whitespace-pre-wrap tw-break-all tw-rounded-lg tw-bg-black tw-p-4 tw-font-mono tw-text-xs tw-leading-5 tw-text-gray-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300"
                >
                  {digest && (
                    <div className="tw-mb-2">
                      {t(locale, "interface.digestLabel")} {digest}
                    </div>
                  )}
                  {resolvedStackTrace}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
