"use client";

import DropForgeStatusPill from "@/components/drop-forge/DropForgeStatusPill";
import { ApiMemesAirdropPolicy } from "@/generated/models/ApiMemesAirdropPolicy";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

export default function AirdropPolicyPill({
  policy,
}: Readonly<{ policy: ApiMemesAirdropPolicy | undefined }>) {
  const locale = useBrowserLocale();
  if (policy === undefined) return null;
  return (
    <DropForgeStatusPill
      className="tw-bg-iron-900 tw-text-iron-200 tw-ring-iron-700"
      label={t(
        locale,
        policy === ApiMemesAirdropPolicy.NetworkMuseum
          ? "dropForge.airdropPolicy.networkMuseum"
          : "dropForge.airdropPolicy.epoch1"
      )}
    />
  );
}
