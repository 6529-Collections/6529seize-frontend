import { ChatBubbleLeftRightIcon } from "@heroicons/react/24/outline";

interface WaveDropsEmptyPlaceholderProps {
  readonly dropId: string | null;
  /** A closed chat whose history was deleted: nothing to start. */
  readonly closed?: boolean | undefined;
}

export default function WaveDropsEmptyPlaceholder({
  dropId,
  closed = false,
}: WaveDropsEmptyPlaceholderProps) {
  return (
    <div className="tw-flex tw-items-center tw-justify-center tw-px-4 tw-py-16">
      <div className="tw-flex tw-max-w-xs tw-flex-col tw-items-center tw-gap-4 tw-text-center">
        <ChatBubbleLeftRightIcon className="tw-size-10 tw-text-iron-600" />
        <div className="tw-space-y-1.5">
          <p className="tw-text-base tw-font-medium tw-text-iron-300">
            {closed ? "No messages" : "Start the conversation"}
          </p>
          {dropId && !closed && (
            <p className="tw-text-sm tw-text-iron-500">
              Share your thoughts and join the discussion
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
