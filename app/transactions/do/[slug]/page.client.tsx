"use client";

import DoScreen from "@/components/transactions/do/DoScreen";
import { entryBySlug } from "@/lib/chain-transactions/do/entryBySlug";

/**
 * The screen /transactions/do/{slug} opens, looked up again in the browser:
 * an entry's reads and checks are functions, which a server page can't hand
 * to the browser. The page has already refused a slug with no screen.
 */
export default function DoSlugScreen({ slug }: { readonly slug: string }) {
  const at = entryBySlug(slug);
  return at === null ? null : <DoScreen entry={at.entry} />;
}
