"use client";

import { useRouter } from "next/navigation";
import { getEncryptedMessagesRoute } from "@/helpers/navigation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import { useE2eeComposePrefill } from "../e2eeComposePrefill";
import { MessageDetailSkeleton } from "@/components/messages/MessagesSkeleton";
import { E2eeRouteGate } from "../gate/E2eeRouteGate";
import { E2eePageShell } from "../ui/E2eePageShell";
import { NewMessageForm } from "./NewMessageForm";

/** Compatibility route, including the explicit handoff from a legacy chat. */
export function E2eeNewConversation() {
  const locale = useBrowserLocale();
  const router = useRouter();
  const prefill = useE2eeComposePrefill("dm");

  return (
    <E2eePageShell
      title={t(locale, "quickDm.createModalTitle")}
      backHref={getEncryptedMessagesRoute()}
      backLabel={t(locale, "e2ee.conversation.backToMessages")}
    >
      <E2eeRouteGate
        loading={<MessageDetailSkeleton kind="compose" header={false} />}
      >
        {(e2ee) => {
          const handoff =
            prefill?.ownerProfileId === e2ee.profileId ? prefill : null;
          return (
            <NewMessageForm
              key={e2ee.profileId}
              e2ee={e2ee}
              initialPeople={handoff?.people}
              fromLegacyChat={handoff?.source === "dm"}
              onCancel={() => router.replace(getEncryptedMessagesRoute())}
            />
          );
        }}
      </E2eeRouteGate>
    </E2eePageShell>
  );
}
