"use client";

import { E2eeConversationView } from "../conversation/E2eeConversationView";
import { E2eeNewConversation } from "../new/E2eeNewConversation";

type E2eeRouteView =
  | { readonly kind: "new" }
  | { readonly kind: "conversation"; readonly g: string };

export default function E2eeMessagesRoute({
  view,
}: {
  readonly view: E2eeRouteView;
}) {
  return view.kind === "new" ? (
    <E2eeNewConversation />
  ) : (
    <E2eeConversationView g={view.g} />
  );
}
