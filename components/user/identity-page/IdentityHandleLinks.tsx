"use client";

import { PencilIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { HANDLE_RELEASE_HREF } from "./handleLinks";
import { HANDLE_SECTION, openOwnSection } from "./ownSections";
import { useOwnChainTools } from "./useOwnChainTools";

const LINK_CLASS =
  "tw-font-medium tw-text-primary-300 tw-no-underline desktop-hover:hover:tw-text-primary-200";

/**
 * Under the name, on your own identity: "Change your handle" (or "Claim a
 * handle" while it has none), which opens the handle section on the
 * Identity tab, and "Release your handle" once its screen exists. Shown
 * signed in with one of the identity's wallets on the chain;
 * IdentityHandleLinksLazy loads it on your own identity alone.
 */
export default function IdentityHandleLinks({
  profile,
  compact = false,
}: {
  readonly compact?: boolean;
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  // Null outside the App Router's tree, though its type doesn't say so.
  const params = useParams() as ReturnType<typeof useParams> | null;
  const user = (
    params?.["user"]?.toString() ??
    profile.handle ??
    ""
  ).toLowerCase();
  const { wallet, identity } = useOwnChainTools(profile);
  if (wallet === null || identity === null || user === "") {
    return null;
  }
  const hasHandle = identity.handle !== null;
  const pencil = compact && hasHandle;
  const label = t(
    locale,
    hasHandle ? "identityPage.own.changeHandle" : "identityPage.own.claimHandle"
  );
  return (
    <p
      className={`tw-m-0 tw-flex tw-max-w-full tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-text-[13px] tw-leading-5 ${compact ? "" : "tw-mt-2"}`}
      data-handle-links=""
    >
      <Link
        href={`/${encodeURIComponent(user)}#${HANDLE_SECTION}`}
        scroll={false}
        onClick={() => openOwnSection(HANDLE_SECTION)}
        className={
          pencil
            ? "-tw-my-[7px] -tw-ms-2 tw-inline-flex tw-size-11 tw-items-center tw-justify-center tw-text-iron-400 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
            : LINK_CLASS
        }
        aria-label={pencil ? label : undefined}
      >
        {pencil ? (
          <PencilIcon aria-hidden="true" className="tw-size-4" />
        ) : (
          label
        )}
      </Link>
      {hasHandle && HANDLE_RELEASE_HREF !== null ? (
        <>
          <span aria-hidden="true" className="tw-text-iron-500">
            ·
          </span>
          <Link href={HANDLE_RELEASE_HREF} className={LINK_CLASS}>
            {t(locale, "identityPage.own.releaseHandle")}
          </Link>
        </>
      ) : null}
    </p>
  );
}
