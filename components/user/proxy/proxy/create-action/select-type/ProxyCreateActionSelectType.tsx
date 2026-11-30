import { PROFILE_PROXY_AVAILABLE_ACTIONS } from "@/entities/IProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import ProxyCreateActionSelectTypeItem from "./ProxyCreateActionSelectTypeItem";
import Button from "@/components/utils/button/Button";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { isRatingProxyAction } from "@/lib/identity-move/editGuard";

export default function ProxyCreateActionSelectType({
  currentActions,
  setSelectedActionType,
  onCancel,
}: {
  readonly currentActions: ApiProfileProxyAction[];
  readonly setSelectedActionType: (
    actionType: ApiProfileProxyActionType
  ) => void;
  readonly onCancel?: (() => void) | undefined;
}) {
  const identityEditingPaused = useIdentityEditingPaused();
  const locale = useBrowserLocale();
  const isActionAvailable = (
    actionType: ApiProfileProxyActionType
  ): boolean => {
    if (!PROFILE_PROXY_AVAILABLE_ACTIONS.includes(actionType)) {
      return false;
    }
    if (identityEditingPaused && isRatingProxyAction(actionType)) {
      return false;
    }
    switch (actionType) {
      case ApiProfileProxyActionType.AllocateRep:
        return !currentActions.some(
          (action) =>
            action.action_type === ApiProfileProxyActionType.AllocateRep
        );
      case ApiProfileProxyActionType.AllocateCic:
        return !currentActions.some(
          (action) =>
            action.action_type === ApiProfileProxyActionType.AllocateCic
        );
      case ApiProfileProxyActionType.CreateWave:
        return !currentActions.some(
          (action) =>
            action.action_type === ApiProfileProxyActionType.CreateWave
        );
      case ApiProfileProxyActionType.ReadWave:
        return !currentActions.some(
          (action) => action.action_type === ApiProfileProxyActionType.ReadWave
        );
      case ApiProfileProxyActionType.CreateDropToWave:
        return !currentActions.some(
          (action) =>
            action.action_type === ApiProfileProxyActionType.CreateDropToWave
        );
      case ApiProfileProxyActionType.RateWaveDrop:
        return !currentActions.some(
          (action) =>
            action.action_type === ApiProfileProxyActionType.RateWaveDrop
        );
      case ApiProfileProxyActionType.PublishCms:
        return !currentActions.some(
          (action) =>
            action.action_type === ApiProfileProxyActionType.PublishCms
        );
      default:
        assertUnreachable(actionType);
        return false;
    }
  };

  const availableActions = Object.values(ApiProfileProxyActionType).filter(
    isActionAvailable
  );

  return (
    <div>
      <p className="tw-mb-2 tw-mt-0 tw-text-[11px] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-wider tw-text-iron-500">
        {t(locale, "user.proxy.selectAction")}
      </p>
      <ul className="motion-safe:tw-animate-in motion-safe:tw-fade-in tw-m-0 tw-list-none tw-overflow-hidden tw-rounded-xl tw-bg-iron-950 tw-p-0 motion-safe:tw-duration-150">
        {availableActions.map((actionType) => (
          <ProxyCreateActionSelectTypeItem
            key={actionType}
            actionType={actionType}
            setSelectedActionType={setSelectedActionType}
          />
        ))}
        {onCancel && (
          <li className="tw-px-4 tw-py-3">
            <Button variant="secondary" size="md" onClick={onCancel}>
              {t(locale, "user.proxy.cancel")}
            </Button>
          </li>
        )}
      </ul>
    </div>
  );
}
