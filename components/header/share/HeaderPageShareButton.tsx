"use client";

import { usePageShareLocale } from "./header-share/usePageShareLocale";
import { t } from "@/i18n/messages";
import { Share } from "@capacitor/share";
import ShareArrowIcon from "@/components/common/icons/ShareArrowIcon";
import IconButton from "@/components/utils/button/IconButton";
import { showAppToast } from "@/components/utils/toast/AppToast";
import type { PageShareSystemShareAdapter } from "./header-share/shareUtils";
import { useSystemShare } from "./header-share/useSystemShare";

const CAPACITOR_PAGE_SHARE_ADAPTER: PageShareSystemShareAdapter = {
  canShare: async () => {
    const result = await Share.canShare();
    return result.value;
  },
  share: async ({ title, url }) => {
    await Share.share({ title, url });
  },
};

export function useHeaderPageShare(isCapacitor: boolean) {
  const locale = usePageShareLocale();
  const { isPending, shareCurrentPage } = useSystemShare({
    enabled: true,
    systemShareAdapter: isCapacitor ? CAPACITOR_PAGE_SHARE_ADAPTER : undefined,
    usePublicUrl: isCapacitor,
  });

  const sharePage = async () => {
    const outcome = await shareCurrentPage();
    if (outcome === "unavailable") {
      showAppToast({
        type: "error",
        title: (
          <span lang={locale}>
            {t(locale, "headerShare.social.systemShareUnavailable")}
          </span>
        ),
      });
    }
  };

  return { locale, isPending, sharePage };
}

export default function HeaderPageShareButton({
  isCapacitor,
}: {
  readonly isCapacitor: boolean;
}) {
  const { locale, isPending, sharePage } = useHeaderPageShare(isCapacitor);

  return (
    <IconButton
      lang={locale}
      type="button"
      variant="contrast"
      size={36}
      pending={isPending}
      aria-label={t(locale, "headerPageShare.trigger.ariaLabel")}
      title={t(locale, "headerPageShare.trigger.title")}
      onClick={() => void sharePage()}
      disabled={isPending}
      aria-busy={isPending ? "true" : undefined}
    >
      <ShareArrowIcon
        className="tw-size-5 tw-flex-shrink-0"
        aria-hidden="true"
      />
    </IconButton>
  );
}
