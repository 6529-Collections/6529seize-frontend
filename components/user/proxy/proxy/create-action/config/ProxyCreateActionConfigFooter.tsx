import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import {
  PROXY_CREATE_CONFIG_BUTTON,
  PROXY_CREATE_CONFIG_BUTTONS_WITH_DIVIDER,
} from "./proxyCreateConfigStyles";

export default function ProxyCreateActionConfigFooter({
  onCancel,
  onSubmit,
}: {
  readonly onCancel: () => void;
  readonly onSubmit: () => void;
}) {
  const locale = useBrowserLocale();
  return (
    <div className={PROXY_CREATE_CONFIG_BUTTONS_WITH_DIVIDER}>
      <Button
        variant="secondary"
        size="md"
        onClick={onCancel}
        fullWidth
        className={PROXY_CREATE_CONFIG_BUTTON}
      >
        {t(locale, "user.proxy.cancel")}
      </Button>
      <Button
        variant="action"
        size="md"
        onClick={onSubmit}
        fullWidth
        className={PROXY_CREATE_CONFIG_BUTTON}
      >
        {t(locale, "user.proxy.save")}
      </Button>
    </div>
  );
}
