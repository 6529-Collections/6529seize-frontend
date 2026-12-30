import type { ProcessedContent } from "./media-utils";
import ContentSegmentComponent from "./ContentSegmentComponent";
import MediaThumbnail from "./MediaThumbnail";

interface ContentDisplayProps {
  readonly content: ProcessedContent;
  readonly onClick?: (() => void) | undefined;
  readonly actionLabel?: string;
  readonly className?: string | undefined;
  readonly textClassName?: string | undefined;
  readonly shouldClamp?: boolean;
  readonly linkify?: boolean;
  readonly linkClassName?: string | undefined;
}

/**
 * Component to display processed content with text segments and media
 */
export default function ContentDisplay({
  content,
  onClick,
  actionLabel,
  className,
  textClassName,
  shouldClamp = true,
  linkify = true,
  linkClassName,
}: ContentDisplayProps) {
  const clampClass = shouldClamp ? "tw-line-clamp-1" : "";
  const containerClasses = [
    "tw-text-iron-400 tw-font-normal tw-text-sm tw-flex tw-items-center tw-gap-1.5",
    onClick
      ? "tw-min-h-6 tw-cursor-pointer tw-rounded tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300"
      : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  const textClasses = [clampClass, textClassName ?? ""]
    .filter(Boolean)
    .join(" ");

  const body = (
    <>
      <span className={textClasses}>
        {/* Render segments in their original order */}
        {content.segments.map((segment, i) => (
          <ContentSegmentComponent
            key={`segment-${i}`}
            segment={segment}
            index={i}
            linkify={!onClick && linkify}
            linkClassName={linkClassName}
          />
        ))}
      </span>

      {/* Render API media at the end */}
      {content.apiMedia.map((media, i) => (
        <MediaThumbnail key={`api-media-${i}`} media={media} />
      ))}
    </>
  );

  if (!onClick) {
    return <span className={containerClasses}>{body}</span>;
  }

  return (
    <button
      type="button"
      className={containerClasses}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {actionLabel && <span className="tw-sr-only">{actionLabel}</span>}
      {body}
    </button>
  );
}
