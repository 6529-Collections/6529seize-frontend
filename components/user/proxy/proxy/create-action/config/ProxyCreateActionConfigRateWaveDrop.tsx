import type { CreateProxyRateWaveDropAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import ProxyCreateActionConfigFooter from "./ProxyCreateActionConfigFooter";

export default function ProxyCreateActionConfigRateWaveDrop({
  endTime,
  onSubmit,
  onCancel,
}: {
  readonly endTime: number | null;
  readonly onSubmit: (action: CreateProxyRateWaveDropAction) => void;
  readonly onCancel: () => void;
}) {
  const handleSubmit = () =>
    onSubmit({
      action_type: ApiProfileProxyActionType.RateWaveDrop,
      end_time: endTime,
    });
  return (
    <ProxyCreateActionConfigFooter
      onCancel={onCancel}
      onSubmit={handleSubmit}
    />
  );
}
