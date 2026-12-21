import { notFound, redirect } from "next/navigation";
import { getAppMetadata } from "@/components/providers/metadata";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import {
  getEncryptedMessagesRoute,
  type RouteSearchParams,
  withRouteSearchParams,
} from "@/helpers/navigation.helpers";

export const metadata = getAppMetadata(
  { title: "Messages" },
  { robots: { index: false, follow: false } }
);

/** Fallback for client navigation that bypasses the configured redirect. */
export default async function EncryptedMessagesPage({
  searchParams,
}: {
  readonly searchParams: Promise<RouteSearchParams>;
}) {
  if (!isE2eeEnabled()) notFound();
  redirect(
    withRouteSearchParams(getEncryptedMessagesRoute(), await searchParams)
  );
}
