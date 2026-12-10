import { notFound, redirect } from "next/navigation";

/** Proxy TDH sits in the identity's Proxy tab. */
export default async function ProxyTdhRedirectPage({
  params,
}: {
  readonly params?: Promise<{ user: string }>;
}) {
  const resolvedParams = params ? await params : undefined;
  const user = resolvedParams?.user;
  if (!user) {
    notFound();
  }
  redirect(`/${user}/proxy`);
}
