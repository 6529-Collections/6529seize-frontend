import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageDetailSkeleton } from "@/components/messages/MessagesSkeleton";
import E2eeMessagesRoute from "@/components/e2ee/routes/E2eeMessagesRoute";
import { getAppMetadata } from "@/components/providers/metadata";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { getEncryptedRouteGroup } from "@/helpers/navigation.helpers";

export const metadata = getAppMetadata(
  { title: "Encrypted chat" },
  { robots: { index: false, follow: false } }
);

// Client-only: messages are decrypted on this device. The server only checks
// the handle's shape and fetches nothing for this route.
export default async function EncryptedConversationPage({
  params,
}: {
  readonly params: Promise<{ group: string }>;
}) {
  if (!isE2eeEnabled()) {
    notFound();
  }

  const group = getEncryptedRouteGroup((await params).group);
  if (!group) {
    notFound();
  }

  return (
    <Suspense fallback={<MessageDetailSkeleton kind="chat" />}>
      <E2eeMessagesRoute view={{ kind: "conversation", g: group }} />
    </Suspense>
  );
}
