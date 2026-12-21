import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-display";
import type { ReactNode } from "react";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";

interface ProfileNameWithAiMarkerProps {
  readonly classification: ApiProfileClassification;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly markerClassName?: string | undefined;
}

const DEFAULT_CLASS_NAME = "tw-inline-flex tw-items-center tw-gap-2";
const MARKER_CLASS_NAME =
  "tw-inline-flex tw-items-center tw-justify-center tw-leading-none";

export default function ProfileNameWithAiMarker({
  classification,
  children,
  className = DEFAULT_CLASS_NAME,
  markerClassName,
}: ProfileNameWithAiMarkerProps) {
  const locale = useBrowserLocale();

  const isAiProfile = classification === ApiProfileClassification.Ai;

  return (
    <span className={className}>
      {isAiProfile && (
        <>
          <span className="tw-sr-only">
            {t(locale, "profileDisplay.aiProfile")}{" "}
          </span>
          <span
            aria-hidden="true"
            className={
              markerClassName
                ? `${MARKER_CLASS_NAME} ${markerClassName}`
                : MARKER_CLASS_NAME
            }
          >
            🤖
          </span>
        </>
      )}
      {children}
    </span>
  );
}
