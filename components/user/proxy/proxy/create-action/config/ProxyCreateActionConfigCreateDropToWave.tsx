import type { CreateProxyCreateDropToWaveAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import ProxyCreateActionConfigFooter from "./ProxyCreateActionConfigFooter";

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
    <ProxyCreateActionConfigFooter
      onCancel={onCancel}
      onSubmit={handleSubmit}
    />
  );
}
