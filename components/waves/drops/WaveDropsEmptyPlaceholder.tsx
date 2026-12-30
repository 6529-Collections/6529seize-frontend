import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import { ChatBubbleLeftRightIcon } from "@heroicons/react/24/outline";

interface WaveDropsEmptyPlaceholderProps {
  readonly dropId: string | null;
}

export default function WaveDropsEmptyPlaceholder({
  dropId,
}: WaveDropsEmptyPlaceholderProps) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-items-center tw-justify-center tw-py-16 tw-px-4">
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-4 tw-max-w-xs tw-text-center">
        <ChatBubbleLeftRightIcon className="tw-size-10 tw-text-iron-600" />
        <div className="tw-space-y-1.5">
          <p className="tw-text-base tw-font-medium tw-text-iron-300">
            {t(locale, "waves.dropControls.waveChat.startConversationHeading")}
          </p>
          {dropId && (
            <p className="tw-text-sm tw-text-iron-500">
              {t(
                locale,
                "waves.dropControls.waveChat.shareThoughtsInstruction"
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
