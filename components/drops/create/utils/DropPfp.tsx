import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-drop-controls";
import ProfileAvatar, {
  ProfileBadgeSize,
  type ProfileAvatarSize,
} from "@/components/common/profile/ProfileAvatar";
import { DropPartSize } from "@/components/drops/view/part/DropPart.types";

const AVATAR_SIZE_MAP: Record<DropPartSize, ProfileBadgeSize> = {
  [DropPartSize.SMALL]: ProfileBadgeSize.SMALL,
  [DropPartSize.MEDIUM]: ProfileBadgeSize.MEDIUM,
  [DropPartSize.LARGE]: ProfileBadgeSize.LARGE,
};

export default function DropPfp({
  pfpUrl,
  size,
  profileSize,
}: {
  readonly pfpUrl: string | null | undefined;
  readonly size?: DropPartSize | undefined;
  readonly profileSize?: ProfileAvatarSize | undefined;
}) {
  const locale = useBrowserLocale();

  const effectiveSize =
    profileSize ?? AVATAR_SIZE_MAP[size ?? DropPartSize.MEDIUM];
  return (
    <ProfileAvatar
      pfpUrl={pfpUrl}
      size={effectiveSize}
      alt={t(locale, "waveDropControls.createDropProfileAction")}
    />
  );
}
