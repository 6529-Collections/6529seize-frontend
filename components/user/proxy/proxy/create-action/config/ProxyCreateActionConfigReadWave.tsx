import type { CreateProxyReadWaveAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import ProxyCreateActionConfigFooter from "./ProxyCreateActionConfigFooter";

export default function ProxyCreateActionConfigReadWave({
  endTime,
  onSubmit,
  onCancel,
}: {
  readonly endTime: number | null;
  readonly onSubmit: (action: CreateProxyReadWaveAction) => void;
  readonly onCancel: () => void;
}) {
  const handleSubmit = () =>
    onSubmit({
      action_type: ApiProfileProxyActionType.ReadWave,
      end_time: endTime,
    });
  return (
    <ProxyCreateActionConfigFooter
      onCancel={onCancel}
      onSubmit={handleSubmit}
    />
  );
}
