"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  NETWORK_PAGE_TITLE_CLASSES,
  NETWORK_REFERENCE_PAGE_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { identityPagePath } from "@/lib/chain-identity/identityPageTarget";
import ChainIdentityPage from "./ChainIdentityPage";
import { useIdentityPageDecisionState } from "./useIdentityPageHandle";

/**
 * `/network/identity`: your identity page, where your identity is on the
 * chain and 6529.io has its handle (at the tab that holds the part the
 * link's #fragment names); otherwise the page that creates an identity and
 * shows requests to join one. Until that is decided (and in the server's
 * HTML, which can't know the wallet) it says it is reading the 6529
 * chain, so nothing of the page shows that is then taken away. Once a try
 * of that read has failed it says the chain is slow to answer, with Try
 * again.
 */
export default function NetworkIdentityRoute() {
  const locale = useBrowserLocale();
  const router = useRouter();
  const hydrated = useHasHydrated();
  // A failed read keeps the page here: its Try again reads in place.
  const { decision, slow, retry } = useIdentityPageDecisionState({
    holdFailure: true,
  });
  const handle = hydrated ? decision : undefined;

  useEffect(() => {
    if (typeof handle === "string") {
      router.replace(identityPagePath(handle, globalThis.location.hash));
    }
  }, [handle, router]);

  if (handle === null) {
    return <ChainIdentityPage />;
  }
  if (handle === undefined && hydrated && slow) {
    return (
      <main className={NETWORK_REFERENCE_PAGE_CLASSES}>
        <h1 className={NETWORK_PAGE_TITLE_CLASSES}>
          {t(locale, "chainIdentity.title")}
        </h1>
        <p
          role="status"
          className="tw-mt-4 tw-text-sm tw-text-iron-300"
          data-identity-route="slow"
        >
          {t(locale, "chainIdentity.page.slow")}
        </p>
        <Button
          variant="secondary"
          size="md"
          className="tw-mt-3"
          onClick={retry}
        >
          {t(locale, "chainIdentity.retry")}
        </Button>
      </main>
    );
  }
  return (
    <main className={NETWORK_REFERENCE_PAGE_CLASSES}>
      <h1 className={NETWORK_PAGE_TITLE_CLASSES}>
        {t(locale, "chainIdentity.title")}
      </h1>
      <p
        role="status"
        className="tw-mt-4 tw-text-sm tw-text-iron-400"
        data-identity-route={handle === undefined ? "deciding" : "opening"}
      >
        {t(
          locale,
          handle === undefined
            ? "chainIdentity.page.loading"
            : "chainIdentity.opening"
        )}
      </p>
    </main>
  );
}
