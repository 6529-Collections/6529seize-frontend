import { CICType } from "@/entities/IProfile";

const CIC_COLOR: Record<CICType, string> = {
  [CICType.INACCURATE]: "tw-bg-[#F97066]",
  [CICType.UNKNOWN]: "tw-bg-[#FEDF89]",
  [CICType.PROBABLY_ACCURATE]: "tw-bg-[#AAF0C4]",
  [CICType.ACCURATE]: "tw-bg-[#73E2A3]",
  [CICType.HIGHLY_ACCURATE]: "tw-bg-[#3CCB7F]",
};

export enum ProfileLevelSize {
  SMALL = "SMALL",
  MEDIUM = "MEDIUM",
  LARGE = "LARGE",
  XLARGE = "XLARGE",
}

const LEVEL_SIZE_CLASSES: Record<ProfileLevelSize, string> = {
  [ProfileLevelSize.SMALL]: "tw-h-4 tw-w-4 tw-text-[9px]",
  [ProfileLevelSize.MEDIUM]: "tw-h-5 tw-w-5 tw-text-[0.625rem]",
  [ProfileLevelSize.LARGE]: "tw-h-6 tw-w-6 tw-text-[0.75rem]",
  [ProfileLevelSize.XLARGE]: "tw-h-8 tw-w-8 tw-text-[1rem]",
};

// Levels have no top. From level 100 the digits don't fit the circle, so
// the badge keeps its height and font and grows sideways into a pill.
const WIDE_LEVEL_SIZE_CLASSES: Record<ProfileLevelSize, string> = {
  [ProfileLevelSize.SMALL]: "tw-h-4 tw-min-w-4 tw-px-[3px] tw-text-[9px]",
  [ProfileLevelSize.MEDIUM]: "tw-h-5 tw-min-w-5 tw-px-1 tw-text-[0.625rem]",
  [ProfileLevelSize.LARGE]: "tw-h-6 tw-min-w-6 tw-px-1 tw-text-[0.75rem]",
  [ProfileLevelSize.XLARGE]: "tw-h-8 tw-min-w-8 tw-px-1.5 tw-text-[1rem]",
};

/**
 * Height, width and font of a level badge: a circle below level 100, a pill
 * of the same height and font from 100 up. For badges drawn like this one
 * outside ProfileLevel, such as the wave small leaderboard's.
 */
export function getLevelBadgeSizeClasses(
  level: number,
  size: ProfileLevelSize
): string {
  return (level >= 100 ? WIDE_LEVEL_SIZE_CLASSES : LEVEL_SIZE_CLASSES)[size];
}

const CIC_SIZE_CLASSES: Record<ProfileLevelSize, string> = {
  [ProfileLevelSize.SMALL]: "-tw-top-[0.1875rem] tw-h-2 tw-w-2",
  [ProfileLevelSize.MEDIUM]: "-tw-top-1 tw-h-2 tw-w-2",
  [ProfileLevelSize.LARGE]: "-tw-top-1.5 tw-h-3 tw-w-3",
  [ProfileLevelSize.XLARGE]: "-tw-top-2 tw-h-4 tw-w-4",
};

const TEXT_COLOR_CLASSES = {
  "iron-50": "tw-text-iron-50",
  "iron-300": "tw-text-iron-300",
  black: "tw-text-black",
} as const;

type LevelTextColor = keyof typeof TEXT_COLOR_CLASSES;

interface ProfileLevelProps {
  readonly level: number;
  readonly cicType: CICType;
  readonly color?: LevelTextColor | undefined;
  readonly size?: ProfileLevelSize | undefined;
}

export default function ProfileLevel({
  level,
  cicType,
  color,
  size = ProfileLevelSize.MEDIUM,
}: ProfileLevelProps) {
  const mainColorClass =
    TEXT_COLOR_CLASSES[color ?? "iron-300"] ?? TEXT_COLOR_CLASSES["iron-300"];
  const sizeClasses = getLevelBadgeSizeClasses(level, size);

  return (
    <div className="tw-relative">
      <div
        className={`${sizeClasses} tw-flex tw-items-center tw-justify-center tw-rounded-full tw-bg-gradient-to-br tw-from-iron-800 tw-to-iron-900 tw-font-bold tw-leading-3 tw-ring-1 tw-ring-inset tw-ring-iron-700 ${mainColorClass}`}
      >
        {level}
      </div>
      <span
        className={`${CIC_SIZE_CLASSES[size]} ${CIC_COLOR[cicType]} tw-absolute -tw-right-1 tw-block tw-flex-shrink-0 tw-rounded-full`}
      ></span>
    </div>
  );
}
