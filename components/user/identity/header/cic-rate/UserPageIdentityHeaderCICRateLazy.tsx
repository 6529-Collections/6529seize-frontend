"use client";

import type { ComponentProps } from "react";

import { createLazyComponentLoader } from "@/components/utils/lazy-load/createLazyComponentLoader";
import LazyBodyLoading from "@/components/utils/lazy-load/LazyBodyLoading";

import type UserPageIdentityHeaderCICRateComponent from "./UserPageIdentityHeaderCICRate";

type CICRateProps = ComponentProps<
  typeof UserPageIdentityHeaderCICRateComponent
>;

const cicRateLoader = createLazyComponentLoader<CICRateProps>(
  () => import("./UserPageIdentityHeaderCICRate")
);

/**
 * Fetches the NIC rate form ahead of its first open: on the visitor's first
 * interaction with the page, or once the browser is idle. Opening never
 * depends on it: the form loads on demand too.
 */
export const useCICRateFormEarlyPreload = cicRateLoader.usePreloadEarly;

const LoadedCICRate = cicRateLoader.Loaded;

/**
 * The NIC rate form, in its own chunk. It brings the chain rating writer,
 * which a page that only shows an identity doesn't need. Once the chunk is
 * cached the form renders in the same commit as the open.
 */
export default function UserPageIdentityHeaderCICRateLazy(
  props: Readonly<CICRateProps>
) {
  const isReady = cicRateLoader.useIsReady();
  if (!isReady) {
    return <LazyBodyLoading />;
  }
  return <LoadedCICRate {...props} />;
}
