"use client";

import { useAuth } from "@/components/auth/Auth";
import IosPushPermissionNotice from "@/components/notifications/IosPushPermissionNotice";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { getStableDeviceId } from "@/components/notifications/stable-device-id";
import Button from "@/components/utils/button/Button";
import { getBrowserAppEnvironment } from "@/config/appEnvironment";
import type { ApiPushNotificationSettings } from "@/generated/models/ApiPushNotificationSettings";
import { useAppStorefront } from "@/hooks/useAppStorefront";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { t, type MessageKey } from "@/i18n/messages";
import { commonApiFetch, commonApiPut } from "@/services/api/common-api";
import { useMutation } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import Toggle from "react-toggle";

interface PushNotificationSettingsProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

const SETTINGS_LABELS: Record<keyof ApiPushNotificationSettings, MessageKey> = {
  identity_rep: "interface.pushIdentityRep",
  identity_nic: "interface.pushIdentityNic",
  identity_subscribed: "interface.pushNewFollows",
  identity_mentioned: "notifications.filter.option.mentions",
  drop_quoted: "interface.pushQuoted",
  drop_replied: "interface.pushReplied",
  drop_voted: "interface.pushVoted",
  drop_reacted: "interface.pushReacted",
  drop_boosted: "interface.pushBoosted",
  wave_created: "interface.pushWaveInvites",
  subscription_coverage: "interface.pushSubscriptionCoverage",
};

const DEFAULT_SETTINGS: ApiPushNotificationSettings = {
  identity_subscribed: true,
  identity_mentioned: true,
  identity_rep: true,
  identity_nic: true,
  drop_quoted: true,
  drop_replied: true,
  drop_voted: true,
  drop_reacted: true,
  drop_boosted: true,
  wave_created: true,
  subscription_coverage: true,
};

function AppStorefrontReadout() {
  const locale = useBrowserLocale();
  const { countryCode, status } = useAppStorefront();
  let label = t(locale, "appSidebar.storefrontUnavailable");
  if (countryCode) {
    label = t(locale, "appSidebar.storefrontCountryCode", { countryCode });
  } else if (status === "loading") {
    label = t(locale, "appSidebar.storefrontLoading");
  }

  return (
    <output className="tw-block tw-shrink-0 tw-px-4 tw-pt-4 tw-text-sm tw-text-iron-400 sm:tw-px-6">
      {label}
    </output>
  );
}

export default function PushNotificationSettings({
  isOpen,
  onClose,
}: PushNotificationSettingsProps) {
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const { isCapacitor, isIos, isActive } = useCapacitor();
  const showStorefront =
    isOpen &&
    isCapacitor &&
    isIos &&
    getBrowserAppEnvironment().hostname === "staging.6529.io";
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [originalSettings, setOriginalSettings] =
    useState<ApiPushNotificationSettings | null>(null);
  const [currentSettings, setCurrentSettings] =
    useState<ApiPushNotificationSettings | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateScrollState = () => {
      setCanScrollUp(el.scrollTop > 0);
      setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    };

    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(el);

    return () => {
      el.removeEventListener("scroll", updateScrollState);
      resizeObserver.disconnect();
    };
  }, [currentSettings]);

  const showLoadFailure = useEffectEvent(() => {
    setToast({
      title: t(locale, "interface.pushLoadFailed"),
      type: "error",
    });
  });

  // Get device ID and fetch settings when opened
  useEffect(() => {
    if (!isOpen) return;

    const loadSettings = async () => {
      setIsLoading(true);
      try {
        const id = await getStableDeviceId();
        setDeviceId(id);

        try {
          const settings = await commonApiFetch<ApiPushNotificationSettings>({
            endpoint: `push-notifications/settings/${id}`,
          });
          setOriginalSettings(settings);
          setCurrentSettings(settings);
        } catch (error: unknown) {
          const status =
            (error as { status?: number })?.status ??
            (error as { response?: { status?: number } })?.response?.status;
          if (status === 404) {
            setOriginalSettings(DEFAULT_SETTINGS);
            setCurrentSettings(DEFAULT_SETTINGS);
          } else {
            console.error("Error fetching push notification settings:", error);
            showLoadFailure();
          }
        }
      } catch (error) {
        console.error("Error loading push notification settings:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadSettings();
  }, [isOpen]);

  const hasChanges = Boolean(
    currentSettings &&
    originalSettings &&
    Object.keys(originalSettings).some(
      (key) =>
        originalSettings[key as keyof ApiPushNotificationSettings] !==
        currentSettings[key as keyof ApiPushNotificationSettings]
    )
  );

  const updateSetting = useCallback(
    (key: keyof ApiPushNotificationSettings, value: boolean) => {
      setCurrentSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
    },
    []
  );

  const { mutateAsync: saveSettings, isPending: isSaving } = useMutation({
    mutationFn: async () => {
      if (!deviceId || !currentSettings) return;
      return await commonApiPut<
        ApiPushNotificationSettings,
        ApiPushNotificationSettings
      >({
        endpoint: `push-notifications/settings/${deviceId}`,
        body: currentSettings,
      });
    },
    onSuccess: () => {
      setOriginalSettings(currentSettings);
      setToast({
        message: t(locale, "interface.pushSaved"),
        type: "success",
      });
      onClose();
    },
    onError: (error: unknown) => {
      console.error("Error saving push notification settings:", error);
      setToast({
        title: t(locale, "interface.pushSaveFailed"),
        type: "error",
      });
    },
  });

  const handleSave = useCallback(async () => {
    await saveSettings();
  }, [saveSettings]);

  const settingKeys = Object.keys(SETTINGS_LABELS) as Array<
    keyof ApiPushNotificationSettings
  >;
  let saveButtonLabel = t(locale, "interface.pushNoChanges");
  if (isSaving) {
    saveButtonLabel = t(locale, "common.saving");
  } else if (hasChanges) {
    saveButtonLabel = t(locale, "interface.pushSaveChanges");
  }

  return (
    <MobileWrapperDialog
      title={t(locale, "appSidebar.pushNotifications")}
      isOpen={isOpen}
      onClose={onClose}
      fixedHeight
    >
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-hidden">
        {showStorefront && <AppStorefrontReadout />}
        {isOpen && isCapacitor && isIos && (
          <IosPushPermissionNotice isActive={isActive} />
        )}
        {isLoading && (
          <div
            role="status"
            className="tw-flex tw-flex-1 tw-items-center tw-justify-center tw-py-12"
          >
            <span className="tw-sr-only">{t(locale, "common.loading")}</span>
            <div
              aria-hidden="true"
              className="tw-size-6 motion-safe:tw-animate-spin tw-rounded-full tw-border-2 tw-border-iron-600 tw-border-t-primary-400"
            />
          </div>
        )}
        {!isLoading && !currentSettings && (
          <div className="tw-flex-1 tw-py-8 tw-text-center">
            <p className="tw-text-sm tw-text-iron-400">
              {t(locale, "navigation.controls.notificationSettingsLoadError")}
            </p>
          </div>
        )}
        {!isLoading && currentSettings && (
          <>
            <p className="tw-flex-shrink-0 tw-px-4 tw-pt-4 tw-text-sm tw-text-iron-400 sm:tw-px-6">
              {t(
                locale,
                "navigation.controls.notificationSettingsInstructions"
              )}
            </p>

            <div className="tw-relative tw-flex-1 tw-overflow-hidden">
              {canScrollUp && (
                <div className="tw-pointer-events-none tw-absolute tw-inset-x-0 tw-top-0 tw-z-10 tw-h-20 tw-bg-gradient-to-b tw-from-iron-950 tw-via-iron-950/80 tw-to-transparent" />
              )}
              <div
                ref={scrollRef}
                className="tw-h-full tw-overflow-y-auto tw-px-4 tw-pb-4 tw-pt-4 sm:tw-px-6"
              >
                <div className="tw-divide-y tw-divide-iron-800/50 tw-overflow-hidden tw-rounded-lg tw-border tw-border-iron-800 tw-bg-iron-900/50">
                  {settingKeys
                    .filter(
                      (key) =>
                        !hideNftPurchasing || key !== "subscription_coverage"
                    )
                    .map((key) => (
                      <div
                        key={key}
                        className="tw-flex tw-items-center tw-justify-between tw-px-4 tw-py-3"
                      >
                        <label
                          htmlFor={`toggle-${key}`}
                          className="tw-text-sm tw-text-iron-300"
                        >
                          {t(locale, SETTINGS_LABELS[key])}
                        </label>
                        <Toggle
                          id={`toggle-${key}`}
                          checked={currentSettings[key]}
                          icons={false}
                          onChange={(e) => updateSetting(key, e.target.checked)}
                        />
                      </div>
                    ))}
                </div>
              </div>
              {canScrollDown && (
                <div className="tw-pointer-events-none tw-absolute tw-inset-x-0 tw-bottom-0 tw-z-10 tw-h-20 tw-bg-gradient-to-t tw-from-iron-950 tw-via-iron-950/80 tw-to-transparent" />
              )}
            </div>

            <div className="tw-flex-shrink-0 tw-border-t tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-4 sm:tw-px-6">
              {hasChanges && (
                <p className="tw-mb-2 tw-text-center tw-text-xs tw-text-amber-400">
                  {t(locale, "navigation.controls.tapToSaveChangesPrompt")}
                </p>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={!hasChanges}
                loading={isSaving}
                variant="action"
                size="md"
                fullWidth
              >
                {saveButtonLabel}
              </Button>
            </div>
          </>
        )}
      </div>
    </MobileWrapperDialog>
  );
}
