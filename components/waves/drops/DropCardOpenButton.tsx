import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { getMessageLocale, t } from "@/i18n/messages";

interface DropCardOpenButtonProps {
  readonly title?: string | null | undefined;
  readonly serialNo?: number | undefined;
  readonly onOpen: () => void;
}

// The action sits behind the card content. Draw focus above its media without
// covering independent controls such as profile links and voting buttons.
export function DropCardOpenButton({
  title,
  serialNo,
  onOpen,
}: DropCardOpenButtonProps) {
  const locale = useBrowserLocale();
  const trimmedTitle = title?.trim();
  const numberedTitle =
    serialNo !== undefined && serialNo !== 0 && Number.isFinite(serialNo)
      ? t(locale, "waves.publicDrop.title", { number: serialNo })
      : null;
  const name =
    trimmedTitle !== undefined && trimmedTitle.length > 0
      ? trimmedTitle
      : (numberedTitle ?? t(locale, "waves.leaderboard.grid.untitled"));

  return (
    <button
      type="button"
      lang={getMessageLocale(locale, "waves.leaderboard.grid.openNamed")}
      aria-label={t(locale, "waves.leaderboard.grid.openNamed", {
        title: name,
      })}
      onClick={onOpen}
      className="tw-absolute tw-inset-0 tw-size-full tw-cursor-pointer tw-rounded-xl tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline-none focus-visible:after:tw-pointer-events-none focus-visible:after:tw-absolute focus-visible:after:tw-inset-0 focus-visible:after:tw-z-20 focus-visible:after:tw-rounded-xl focus-visible:after:tw-border-4 focus-visible:after:tw-border-solid focus-visible:after:tw-border-iron-950 focus-visible:after:tw-outline focus-visible:after:tw-outline-2 focus-visible:after:-tw-outline-offset-2 focus-visible:after:tw-outline-primary-300 focus-visible:after:tw-content-['']"
    />
  );
}
