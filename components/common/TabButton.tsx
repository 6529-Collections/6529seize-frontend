"use client";

import { useTransition, type ComponentProps } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

export default function TabButton({
  onClick,
  children,
  className,
  ...props
}: ComponentProps<"button">) {
  const [isPending, startTransition] = useTransition();
  const locale = useBrowserLocale();
  const busy = isPending || props["aria-busy"];

  return (
    <>
      <button
        {...props}
        className={`tw-relative ${className ?? ""}`}
        aria-busy={busy}
        onClick={(event) => startTransition(() => onClick?.(event))}
      >
        {children}
      </button>
      <span role="status" className="tw-sr-only">
        {busy === true || busy === "true"
          ? t(locale, "wave.navigation.loadingSection")
          : ""}
      </span>
    </>
  );
}
