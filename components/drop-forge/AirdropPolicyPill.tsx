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
  if (
    policy !== ApiMemesAirdropPolicy.Epoch1 &&
    policy !== ApiMemesAirdropPolicy.NetworkMuseum
  )
    return null;
  return (
    <DropForgeStatusPill
      showIndicator={false}
      className="tw-bg-iron-900 tw-text-iron-200 tw-ring-iron-700"
      label={t(
        locale,
        policy === ApiMemesAirdropPolicy.NetworkMuseum
          ? "airdropPolicy.networkMuseum"
          : "airdropPolicy.epoch1"
      )}
    />
  );
}
