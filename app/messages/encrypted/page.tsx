import { notFound, redirect } from "next/navigation";
import { getAppMetadata } from "@/components/providers/metadata";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import {
  ENCRYPTED_MESSAGES_WAKE_PARAM,
  getEncryptedMessagesRoute,
  getEncryptedMessagesWakeRoute,
  type RouteSearchParams,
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
  const params = await searchParams;
  redirect(
    params[ENCRYPTED_MESSAGES_WAKE_PARAM] === undefined
      ? getEncryptedMessagesRoute()
      : getEncryptedMessagesWakeRoute()
  );
}
