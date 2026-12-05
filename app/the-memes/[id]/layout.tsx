import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { resolveMemeRoute } from "./memeRouteResolution";

// Validate the ID before any streaming boundary can commit a 200 status,
// including on the nested distribution route.
export default async function MemeCardLayout({
  children,
  params,
}: {
  readonly children: ReactNode;
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if ((await resolveMemeRoute(id)).kind === "missing") notFound();
  return children;
}
