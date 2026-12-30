import clsx from "clsx";
import { CheckIcon } from "@heroicons/react/24/solid";
import { useId, type ReactNode } from "react";
import { Tooltip } from "react-tooltip";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";

function getStatusIndicator(
  showLoader: boolean,
  showCheck: boolean,
  dotClassName: string | undefined
): ReactNode {
  if (showLoader) {
    return <CircleLoader size={CircleLoaderSize.SMALL} />;
  }
  if (showCheck) {
    return <CheckIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />;
  }
  return (
    <span
      className={clsx(
        "tw-inline-block tw-h-1.5 tw-w-1.5 tw-flex-shrink-0 tw-rounded-full",
        dotClassName ?? "tw-bg-current"
      )}
    />
  );
}

export default function DropForgeStatusPill({
  className,
  label,
  showIndicator = true,
  showLoader = false,
  showCheck = false,
  tooltipText,
  dotClassName,
}: Readonly<{
  className: string;
  label: string;
  showIndicator?: boolean;
  showLoader?: boolean;
  showCheck?: boolean;
  tooltipText?: string;
  dotClassName?: string;
}>) {
  const tooltipId = useId();

  return (
    <>
      <span
        {...(tooltipText
          ? {
              "data-tooltip-id": tooltipId,
              "data-tooltip-content": tooltipText,
            }
          : {})}
        className={clsx(
          "tw-inline-flex tw-max-w-full tw-items-center tw-gap-2 tw-rounded-full tw-px-3 tw-py-2 tw-text-sm tw-font-medium tw-leading-tight tw-ring-1 tw-ring-inset",
          tooltipText && "tw-cursor-help",
          className
        )}
      >
        {showIndicator &&
          getStatusIndicator(showLoader, showCheck, dotClassName)}
        <span>{label}</span>
      </span>
      {tooltipText && (
        <Tooltip
          id={tooltipId}
          place="top-start"
          border="1px solid rgba(255, 255, 255, 0.15)"
          opacity={1}
          style={{
            backgroundColor: "#26272B",
            color: "#F4F4F5",
            padding: "8px 10px",
            maxWidth: "260px",
            fontSize: "12px",
            lineHeight: "1.35",
            borderRadius: "8px",
          }}
        />
      )}
    </>
  );
}
