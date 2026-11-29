import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";

/**
 * A generative work's thumbnail: its generator running in a lazy, sandboxed
 * frame that takes no input and is hidden from assistive technology (the
 * card's link names the work). Under reduced motion the frame is hidden and
 * a line says where the work runs.
 */
export function LiveThumbnail({
  src,
  caption,
}: Readonly<{ src: string; caption: string }>) {
  return (
    <div className="tw-relative tw-aspect-square tw-w-full tw-overflow-hidden tw-bg-black">
      <iframe
        src={src}
        title={t(DEFAULT_LOCALE, "museum.catalogue.shell.live.frameTitle", {
          caption,
        })}
        aria-hidden="true"
        tabIndex={-1}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        loading="lazy"
        className="tw-pointer-events-none tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0 motion-reduce:tw-hidden"
      />
      <p className="tw-absolute tw-inset-0 tw-m-0 tw-hidden tw-items-center tw-justify-center tw-p-3 tw-text-center tw-text-xs tw-leading-5 tw-text-iron-300 motion-reduce:tw-flex">
        {t(DEFAULT_LOCALE, "museum.catalogue.work.viewer.liveOnPage")}
      </p>
    </div>
  );
}
