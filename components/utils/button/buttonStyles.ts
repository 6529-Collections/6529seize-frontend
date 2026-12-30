import clsx from "clsx";
import { DROPDOWN_TRIGGER_SURFACE_CLASSES } from "@/components/utils/select/dropdown/dropdownTriggerStyles";

export type ButtonVariant =
  | "ghost"
  | "primary"
  | "action"
  | "leaderboardVote"
  | "secondary"
  | "tertiary"
  | "tertiaryStrong"
  | "tertiaryOutline"
  | "filter"
  | "filterSelected"
  | "dropdown"
  | "success"
  | "positiveToggle"
  | "negativeToggle"
  | "destructive"
  | "destructiveOutline";

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl";

const PRIMARY_CLASSES =
  "tw-border-iron-200 tw-bg-iron-200 tw-text-iron-950 desktop-hover:hover:tw-border-iron-300 desktop-hover:hover:tw-bg-iron-300 desktop-hover:hover:tw-text-iron-950 active:tw-border-iron-400 active:tw-bg-iron-400";

const TERTIARY_SURFACE_CLASSES =
  "tw-bg-iron-950 tw-text-iron-100 desktop-hover:hover:tw-bg-iron-900 desktop-hover:hover:tw-text-white active:tw-bg-black";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  ghost:
    "tw-bg-transparent tw-text-iron-400 enabled:desktop-hover:hover:tw-bg-iron-900/50 enabled:desktop-hover:hover:tw-text-iron-100 enabled:active:tw-bg-iron-900 disabled:tw-opacity-50",
  primary: PRIMARY_CLASSES,
  filterSelected: PRIMARY_CLASSES,
  dropdown: `${DROPDOWN_TRIGGER_SURFACE_CLASSES} tw-border-white/10`,
  action:
    "tw-border-primary-500 tw-bg-primary-500 tw-text-white tw-ring-1 tw-ring-inset tw-ring-white/10 desktop-hover:hover:tw-border-primary-600 desktop-hover:hover:tw-bg-primary-600 active:tw-border-primary-700 active:tw-bg-primary-700",
  leaderboardVote:
    "tw-border-primary-500 tw-bg-primary-600 tw-text-white tw-ring-1 tw-ring-inset tw-ring-white/10 enabled:desktop-hover:hover:tw-border-primary-600 enabled:desktop-hover:hover:tw-bg-blue-700 enabled:active:tw-bg-blue-800",
  secondary:
    "tw-border-white/10 tw-bg-white/[0.07] tw-text-iron-100 desktop-hover:hover:tw-border-white/20 desktop-hover:hover:tw-bg-white/10 desktop-hover:hover:tw-text-iron-50 active:tw-bg-white/5",
  tertiary: `tw-border-iron-800 desktop-hover:hover:tw-border-iron-700 ${TERTIARY_SURFACE_CLASSES}`,
  tertiaryStrong: `tw-border-iron-700 desktop-hover:hover:tw-border-iron-700 ${TERTIARY_SURFACE_CLASSES}`,
  tertiaryOutline:
    "tw-border-iron-700 tw-bg-transparent tw-text-iron-200 desktop-hover:hover:tw-border-iron-600 desktop-hover:hover:tw-bg-iron-900 desktop-hover:hover:tw-text-white active:tw-bg-black",
  filter:
    "tw-border-white/5 tw-bg-iron-900 tw-text-iron-300 desktop-hover:hover:tw-border-white/10 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-iron-50 active:tw-bg-iron-800",
  success:
    "tw-border-emerald-700 tw-bg-emerald-700 tw-text-white desktop-hover:hover:tw-border-emerald-800 desktop-hover:hover:tw-bg-emerald-800 active:tw-border-emerald-800 active:tw-bg-emerald-800",
  positiveToggle:
    "tw-border-iron-700 tw-bg-iron-900 tw-text-iron-400 desktop-hover:hover:tw-border-iron-650 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-iron-300 active:tw-bg-iron-800 aria-pressed:tw-border-emerald-400 aria-pressed:tw-bg-emerald-500/10 aria-pressed:tw-text-emerald-400 desktop-hover:aria-pressed:hover:tw-border-emerald-300 desktop-hover:aria-pressed:hover:tw-bg-emerald-500/15 desktop-hover:aria-pressed:hover:tw-text-emerald-300 aria-pressed:active:tw-bg-emerald-500/20 aria-pressed:focus-visible:tw-outline-emerald-400",
  negativeToggle:
    "tw-border-iron-700 tw-bg-iron-900 tw-text-iron-400 desktop-hover:hover:tw-border-iron-650 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-iron-300 active:tw-bg-iron-800 aria-pressed:tw-border-rose-400 aria-pressed:tw-bg-rose-500/10 aria-pressed:tw-text-rose-400 desktop-hover:aria-pressed:hover:tw-border-rose-300 desktop-hover:aria-pressed:hover:tw-bg-rose-500/15 desktop-hover:aria-pressed:hover:tw-text-rose-300 aria-pressed:active:tw-bg-rose-500/20 aria-pressed:focus-visible:tw-outline-rose-400",
  destructive:
    "tw-border-red tw-bg-red tw-text-iron-950 desktop-hover:hover:tw-border-red/90 desktop-hover:hover:tw-bg-red/90 active:tw-border-red/[0.85] active:tw-bg-red/[0.85]",
  destructiveOutline:
    "tw-border-red/20 tw-bg-red/5 tw-text-red desktop-hover:hover:tw-border-red/30 desktop-hover:hover:tw-bg-red/10 desktop-hover:hover:tw-text-red active:tw-border-red/30 active:tw-bg-red/10 active:tw-text-red",
};

const FOCUS_CLASSES: Partial<Record<ButtonVariant, string>> = {
  positiveToggle: "focus-visible:tw-outline-iron-300",
  negativeToggle: "focus-visible:tw-outline-iron-300",
  destructive: "focus-visible:tw-outline-red",
  destructiveOutline: "focus-visible:tw-outline-red",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "tw-h-8 tw-px-2.5 tw-text-xs",
  sm: "tw-h-9 tw-px-3 tw-text-xs",
  md: "tw-h-10 tw-px-3.5 tw-text-sm",
  lg: "tw-min-h-11 tw-px-5 tw-py-2.5 tw-text-sm",
  xl: "tw-min-h-12 tw-px-5 tw-py-3 tw-text-sm",
};

export function getButtonSizeClasses(size: ButtonSize): string {
  return SIZE_CLASSES[size];
}

interface ButtonStyleOptions {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | null | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly className?: string | undefined;
}

export function getButtonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: ButtonStyleOptions = {}): string {
  const isFilter =
    variant === "filter" ||
    variant === "filterSelected" ||
    variant === "dropdown";
  const withoutShadow = variant === "ghost" || isFilter;
  const fontWeight = isFilter ? "tw-font-medium" : "tw-font-semibold";

  return clsx(
    "tw-inline-flex tw-flex-shrink-0 tw-items-center tw-justify-center tw-gap-x-1.5 tw-whitespace-nowrap tw-rounded-lg tw-transition-colors tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 enabled:tw-cursor-pointer disabled:tw-cursor-not-allowed",
    variant === "ghost"
      ? "tw-border-0 tw-font-medium motion-reduce:tw-transition-none"
      : clsx("tw-border tw-border-solid disabled:tw-opacity-50", fontWeight),
    withoutShadow ? "tw-shadow-none" : "tw-shadow-sm tw-shadow-black/20",
    FOCUS_CLASSES[variant] ?? "focus-visible:tw-outline-primary-400",
    VARIANT_CLASSES[variant],
    size && getButtonSizeClasses(size),
    fullWidth && "tw-w-full",
    className
  );
}
