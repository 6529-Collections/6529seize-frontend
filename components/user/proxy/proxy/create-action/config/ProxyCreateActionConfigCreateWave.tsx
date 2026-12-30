import type { CreateProxyCreateWaveAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import ProxyCreateActionConfigFooter from "./ProxyCreateActionConfigFooter";

export default function ProxyCreateActionConfigCreateWave({
  endTime,
  onSubmit,
  onCancel,
}: {
  readonly endTime: number | null;
  readonly onSubmit: (action: CreateProxyCreateWaveAction) => void;
  readonly onCancel: () => void;
}) {
  const handleSubmit = () =>
    onSubmit({
      action_type: ApiProfileProxyActionType.CreateWave,
      end_time: endTime,
    });
  return (
    <ProxyCreateActionConfigFooter
      onCancel={onCancel}
      onSubmit={handleSubmit}
    />
  );
}
