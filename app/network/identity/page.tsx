import type { Metadata } from "next";
import { notFound } from "next/navigation";
import NetworkIdentityRoute from "@/components/chain-identity/NetworkIdentityRoute";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";

/**
 * The connected wallet's identity on the 6529 Network (chain flows only):
 * your identity page once it is on the chain, else creating one.
 */
export default function NetworkIdentityPage() {
  if (!isChainIdentityEnabled()) {
    notFound();
  }
  return <NetworkIdentityRoute />;
}

export function generateMetadata(): Metadata {
  return getAppMetadata({
    title: t(DEFAULT_LOCALE, "chainIdentity.metadata.title"),
    description: t(DEFAULT_LOCALE, "chainIdentity.metadata.description"),
  });
}
