import { notFound, redirect } from "next/navigation";

export default async function FollowersPage({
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
