import type { CreateProxyCreateDropToWaveAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import Button from "@/components/utils/button/Button";
import {
  PROXY_CREATE_CONFIG_BUTTON,
  PROXY_CREATE_CONFIG_BUTTONS_WITH_DIVIDER,
} from "./proxyCreateConfigStyles";

export default function ProxyCreateActionConfigCreateDropToWave({
  endTime,
  onSubmit,
  onCancel,
}: {
  readonly endTime: number | null;
  readonly onSubmit: (action: CreateProxyCreateDropToWaveAction) => void;
  readonly onCancel: () => void;
}) {
  const handleSubmit = () =>
    onSubmit({
      action_type: ApiProfileProxyActionType.CreateDropToWave,
      end_time: endTime,
    });
  return (
    <div className={PROXY_CREATE_CONFIG_BUTTONS_WITH_DIVIDER}>
      <Button
        variant="secondary"
        size="md"
        onClick={onCancel}
        fullWidth
        className={PROXY_CREATE_CONFIG_BUTTON}
      >
        Cancel
      </Button>
      <Button
        variant="action"
        size="md"
        onClick={handleSubmit}
        fullWidth
        className={PROXY_CREATE_CONFIG_BUTTON}
      >
        Save
      </Button>
    </div>
  );
}
