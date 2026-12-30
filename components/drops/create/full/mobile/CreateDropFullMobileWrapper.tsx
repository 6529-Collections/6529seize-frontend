"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-interactions";
import { CreateDropType } from "@/components/drops/create/types";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";

export default function CreateDropFullMobileWrapper({
  isOpen,
  type,
  onClose,
  onViewClick,
  children,
}: {
  readonly isOpen: boolean;
  readonly type: CreateDropType;
  readonly onClose: () => void;
  readonly onViewClick: () => void;
  readonly children: React.ReactNode;
}) {
  const locale = useBrowserLocale();
  const getTitle = () => {
    switch (type) {
      case CreateDropType.DROP:
        return t(locale, "waves.interactions.composer.post");
      case CreateDropType.QUOTE:
        return t(locale, "waves.interactions.composer.quote");
      default:
        return "";
    }
  };

  return (
    <MobileWrapperDialog
      title={getTitle()}
      isOpen={isOpen}
      onClose={onClose}
      onAfterLeave={onViewClick}
    >
      {children}
    </MobileWrapperDialog>
  );
}
