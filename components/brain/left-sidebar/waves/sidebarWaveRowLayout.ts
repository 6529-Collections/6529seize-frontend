type SidebarWaveRowLayoutVariant = "app" | "web" | "native";

interface SidebarWaveRowLayoutInput {
  readonly isChildRow: boolean;
  readonly isAnnouncement?: boolean;
  readonly isDirectMessage?: boolean;
  readonly hasSubwaveToggle?: boolean;
  readonly phoneMessageRow?: boolean;
  readonly variant: SidebarWaveRowLayoutVariant;
}

interface SidebarWaveRowLayoutClasses {
  readonly rowPaddingClasses: string;
  readonly rowGapClasses: string;
  readonly linkGapClasses: string;
  readonly rowHeightClasses: string;
  readonly guideLineOffsetClasses: string;
}

const DEFAULT_ROW_GAP_CLASSES = "tw-gap-x-4";
const DEFAULT_LINK_GAP_CLASSES = "tw-space-x-3";
const ROOT_WAVE_PADDING_CLASSES = "tw-pl-8 tw-pr-5 touch-only:tw-pl-12";
const NATIVE_PARENT_WAVE_PADDING_CLASSES =
  "tw-pl-8 tw-pr-2 touch-only:tw-pl-12 sm:tw-pr-5";
const SUBWAVE_PADDING_CLASSES = "tw-pl-[86px] tw-pr-5 touch-only:tw-pl-[102px]";
const APP_SUBWAVE_PADDING_CLASSES = `${SUBWAVE_PADDING_CLASSES} md:tw-pl-[82px] md:touch-only:tw-pl-[98px]`;
export const PHONE_MESSAGE_ROW_HEIGHT = 68;
const PHONE_MESSAGE_ROW_LAYOUT = {
  rowPaddingClasses: "tw-px-4",
  rowGapClasses: DEFAULT_ROW_GAP_CLASSES,
  linkGapClasses: DEFAULT_LINK_GAP_CLASSES,
  rowHeightClasses: "tw-h-full",
  guideLineOffsetClasses: "",
} as const;

const DEFAULT_ROW_HEIGHT_CLASSES = "tw-h-full tw-min-h-[62px]";
const CHILD_ROW_HEIGHT_CLASSES = "tw-h-full tw-min-h-[48px]";
export const SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES =
  "tw-left-12 touch-only:tw-left-16";

export const getSidebarWaveRowTextClasses = ({
  isActive,
  hasUnread,
}: {
  readonly isActive: boolean;
  readonly hasUnread: boolean;
}): { readonly name: string; readonly weight: string } => {
  if (isActive) {
    return {
      name: "tw-text-white desktop-hover:group-hover:tw-text-white",
      weight: "tw-font-medium",
    };
  }
  if (hasUnread) {
    return {
      name: "tw-text-iron-300 desktop-hover:group-hover:tw-text-iron-300",
      weight: "tw-font-medium",
    };
  }
  return {
    name: "tw-text-iron-400 desktop-hover:group-hover:tw-text-iron-300",
    weight: "tw-font-normal",
  };
};

const rowLayoutByVariant = {
  native: {
    child: {
      rowPaddingClasses: `${APP_SUBWAVE_PADDING_CLASSES} max-sm:tw-pr-2`,
      rowGapClasses: "tw-gap-x-2",
      linkGapClasses: "tw-space-x-2",
      rowHeightClasses: CHILD_ROW_HEIGHT_CLASSES,
      guideLineOffsetClasses: SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES,
    },
    default: {
      rowPaddingClasses: "tw-px-2 sm:tw-px-5",
      rowGapClasses: DEFAULT_ROW_GAP_CLASSES,
      linkGapClasses: DEFAULT_LINK_GAP_CLASSES,
      rowHeightClasses: DEFAULT_ROW_HEIGHT_CLASSES,
      guideLineOffsetClasses: "",
    },
  },
  app: {
    child: {
      rowPaddingClasses: APP_SUBWAVE_PADDING_CLASSES,
      rowGapClasses: "tw-gap-x-2",
      linkGapClasses: "tw-space-x-2",
      rowHeightClasses: CHILD_ROW_HEIGHT_CLASSES,
      guideLineOffsetClasses: SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES,
    },
    default: {
      rowPaddingClasses: "tw-px-5",
      rowGapClasses: DEFAULT_ROW_GAP_CLASSES,
      linkGapClasses: DEFAULT_LINK_GAP_CLASSES,
      rowHeightClasses: DEFAULT_ROW_HEIGHT_CLASSES,
      guideLineOffsetClasses: "",
    },
  },
  web: {
    child: {
      rowPaddingClasses: `${SUBWAVE_PADDING_CLASSES} md:tw-pl-[78px] md:touch-only:tw-pl-[94px]`,
      rowGapClasses: "tw-gap-x-2",
      linkGapClasses: "tw-space-x-2",
      rowHeightClasses: CHILD_ROW_HEIGHT_CLASSES,
      guideLineOffsetClasses: SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES,
    },
    default: {
      rowPaddingClasses: "tw-px-5",
      rowGapClasses: DEFAULT_ROW_GAP_CLASSES,
      linkGapClasses: DEFAULT_LINK_GAP_CLASSES,
      rowHeightClasses: DEFAULT_ROW_HEIGHT_CLASSES,
      guideLineOffsetClasses: "",
    },
  },
} as const satisfies Record<
  SidebarWaveRowLayoutVariant,
  Record<"child" | "default", SidebarWaveRowLayoutClasses>
>;

export const getSidebarWaveRowLayoutClasses = ({
  isChildRow,
  isAnnouncement = false,
  isDirectMessage = false,
  hasSubwaveToggle = false,
  phoneMessageRow = false,
  variant,
}: SidebarWaveRowLayoutInput): SidebarWaveRowLayoutClasses => {
  if (phoneMessageRow) return PHONE_MESSAGE_ROW_LAYOUT;

  const variantLayout = rowLayoutByVariant[variant];

  if (isChildRow) {
    return variantLayout.child;
  }

  const isNative = variant === "native";
  const useDefaultPadding = isDirectMessage || (isNative && !hasSubwaveToggle);
  const rootPadding = isNative
    ? NATIVE_PARENT_WAVE_PADDING_CLASSES
    : ROOT_WAVE_PADDING_CLASSES;

  return {
    ...variantLayout.default,
    rowPaddingClasses: useDefaultPadding
      ? variantLayout.default.rowPaddingClasses
      : rootPadding,
    rowHeightClasses: isAnnouncement
      ? "tw-h-full tw-min-h-12"
      : variantLayout.default.rowHeightClasses,
  };
};
