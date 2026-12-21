import { Suspense, type ReactNode } from "react";
import { MessagesRouteShell } from "@/components/messages/layout/MessagesLayout";
import MessagesRouteLoading from "@/components/messages/MessagesRouteLoading";

// Chat routes render per request: the shell's wave providers, mounted above
// this layout, read the query (`?serialNo=`, `?drop=`) in their server render
// (contexts/ShellSearchParamsContext.tsx). A `connection()` call here would
// come too late to keep Next from prerendering those providers.
export const dynamic = "force-dynamic";

export default function MessagesRouteLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  // The inbox and its scroll container survive navigation between chats.
  return (
    <Suspense fallback={<MessagesRouteLoading />}>
      <MessagesRouteShell>{children}</MessagesRouteShell>
    </Suspense>
  );
}
