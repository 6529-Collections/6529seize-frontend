import { notFound, redirect } from "next/navigation";

/** The identity page has no xTDH tab; an old link opens the identity. */
export default async function XtdhTabRedirectPage({
  params,
}: {
  readonly params?: Promise<{ user: string }>;
}) {
  const resolvedParams = params ? await params : undefined;
  const user = resolvedParams?.user;
  if (!user) {
    notFound();
  }
  // The segment arrives decoded, so "%2Fexample.com" is "/example.com".
  // Unencoded, it would make "//example.com", another site.
  redirect(`/${encodeURIComponent(user)}`);
}
