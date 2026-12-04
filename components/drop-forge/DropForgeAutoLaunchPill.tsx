"use client";

import DropForgeStatusPill from "@/components/drop-forge/DropForgeStatusPill";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDropForgeLaunch } from "@/hooks/useDropForgeLaunch";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

export function DropForgeAutoLaunchPill() {
  const locale = useBrowserLocale();
  return (
    <DropForgeStatusPill
      className="tw-w-fit tw-bg-fuchsia-950 tw-text-fuchsia-200 tw-ring-fuchsia-400/40"
      dotClassName="tw-bg-fuchsia-400"
      label={t(locale, "dropForge.autoLaunch")}
    />
  );
}

export function DropForgeSavedPlanPill({
  claimId,
  hasSavedPlan,
}: Readonly<{ claimId: number; hasSavedPlan: boolean | undefined }>) {
  const { data } = useDropForgeLaunch(claimId, {
    enabled: hasSavedPlan === undefined,
  });
  return (hasSavedPlan ?? Boolean(data)) ? <DropForgeAutoLaunchPill /> : null;
}
