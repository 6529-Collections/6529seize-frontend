import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import Button from "@/components/utils/button/Button";
import type { ButtonSize } from "@/components/utils/button/buttonStyles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useState, type ReactNode } from "react";

interface HeaderUserConnectProps {
  readonly className?: string | undefined;
  readonly icon?: ReactNode;
  readonly label?: string | undefined;
  readonly size?: ButtonSize | undefined;
}

export default function HeaderUserConnect({
  className,
  icon,
  label,
  size = "lg",
}: HeaderUserConnectProps) {
  const locale = useBrowserLocale();
  const { seizeConnectFresh } = useSeizeConnectContext();
  const { setToast } = useAuth();
  // The first click can still be loading the wallet connection services.
  const [isOpening, setIsOpening] = useState(false);

  const onConnect = async (): Promise<void> => {
    setIsOpening(true);
    try {
      await seizeConnectFresh();
    } catch (error) {
      const message = t(locale, "webSidebar.account.connectFailed");
      console.error(message, error);
      setToast({ message, type: "error" });
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <Button
      onClick={() => {
        void onConnect();
      }}
      type="button"
      variant="primary"
      size={size}
      loading={isOpening}
      className={className}
    >
      {icon}
      <span>{label ?? t(locale, "appSidebar.connect")}</span>
    </Button>
  );
}
