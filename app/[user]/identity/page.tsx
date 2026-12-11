import { permanentRedirect } from "next/navigation";

type PageProps = {
  readonly params?: Promise<{ user: string }>;
  readonly searchParams?: Promise<
    Record<string, string | string[] | undefined>
  >;
};

function buildQueryString(
  params: Record<string, string | string[] | undefined>
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    const values = Array.isArray(value) ? value : [value];
    values.forEach((v) => query.append(key, v));
  }
  return query.toString();
}

export default async function IdentityRedirectPage({
  params,
  searchParams,
}: PageProps) {
  const resolvedParams = params ? await params : undefined;
  const user = resolvedParams?.user ?? "";
  const resolvedSearchParams = searchParams ? await searchParams : undefined;

  const qs = resolvedSearchParams ? buildQueryString(resolvedSearchParams) : "";
  // The segment arrives decoded, so "%2Fexample.com" is "/example.com".
  // Unencoded, it would make "//example.com", another site.
  const path = `/${encodeURIComponent(user)}`;
  const destination = qs ? `${path}?${qs}` : path;
  permanentRedirect(destination);
}
