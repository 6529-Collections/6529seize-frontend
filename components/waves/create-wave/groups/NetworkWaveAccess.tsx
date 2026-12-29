import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import type { CreateWaveConfig } from "@/types/waves.types";

export default function NetworkWaveAccess({
  config,
  subwave,
  selecting,
}: {
  readonly config: CreateWaveConfig;
  readonly subwave: boolean;
  readonly selecting: boolean;
}) {
  const locale = useBrowserLocale();
  const restricted = config.groups.canView !== null;
  const memberPosts = config.chat.enabled && config.groups.canChat !== null;
  if (!restricted && !memberPosts && !selecting && !subwave) return null;
  let audience = selecting
    ? t(locale, "waves.create.groups.networkPicker")
    : null;
  if (restricted) {
    audience = t(locale, "waves.create.groups.networkRead");
  } else if (memberPosts && !subwave) {
    audience = t(locale, "waves.create.groups.networkPost");
  }
  return (
    <div className="tw-mb-4 tw-block tw-space-y-1 tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-300">
      {audience && <output className="tw-block">{audience}</output>}
      {selecting && (
        <span className="tw-block">
          {t(locale, "waves.create.groups.holderNotice")}
        </span>
      )}
      {subwave && (
        <span className="tw-block">
          {t(locale, "waves.create.groups.networkParent")}
        </span>
      )}
      {(restricted || memberPosts || subwave) && (
        <span className="tw-block">
          {t(locale, "waves.create.groups.networkPublic")}
        </span>
      )}
    </div>
  );
}
