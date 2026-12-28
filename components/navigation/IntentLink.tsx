"use client";

import Link from "@/components/navigation/IntentLink";
import { type ComponentProps, useState } from "react";

import { useAfterStartup } from "@/hooks/useAfterStartup";

export type IntentLinkProps = Omit<ComponentProps<typeof Link>, "prefetch"> & {
  // Also prefetches once the page has settled, without waiting for intent.
  readonly prefetchWhenIdle?: boolean | undefined;
};

/**
 * A Link that prefetches when someone points at it, focuses it or touches it.
 * A plain Link prefetches as soon as it is on screen, which downloads the
 * whole chat app on every page that shows a link to /waves or /messages.
 */
export default function IntentLink({
  prefetchWhenIdle = false,
  onPointerEnter,
  onFocus,
  onTouchStart,
  ...props
}: IntentLinkProps) {
  const [hasIntent, setHasIntent] = useState(false);
  const isIdleWarm = useAfterStartup(prefetchWhenIdle);

  return (
    <Link
      {...props}
      // null restores the default prefetch; Next runs it for a visible link.
      prefetch={hasIntent || isIdleWarm ? null : false}
      onPointerEnter={(event) => {
        setHasIntent(true);
        onPointerEnter?.(event);
      }}
      onFocus={(event) => {
        setHasIntent(true);
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        setHasIntent(true);
        onTouchStart?.(event);
      }}
    />
  );
}
