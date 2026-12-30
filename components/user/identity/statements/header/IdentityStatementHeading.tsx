import type { ReactNode } from "react";
import { createPossessionStr } from "@/helpers/Helpers";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/user-collected-stats";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/profile-identity-statements";

export default function IdentityStatementHeading({
  as: Heading,
  className,
  id,
  locale,
  handle,
  kind,
  children,
}: {
  readonly as: "h2" | "h3";
  readonly id?: string;
  readonly className: string;
  readonly children?: ReactNode;
  readonly locale: MessageLocale;
  readonly handle: string | null | undefined;
  readonly kind: "statements" | "wallet";
}) {
  if (children !== undefined && children !== null) {
    return (
      <Heading id={id} className={className}>
        {children}
      </Heading>
    );
  }
  if (!handle) {
    const label =
      kind === "wallet"
        ? "user.collected.stats.distributions.columns.wallet"
        : "user.profile.identity.mobileTabs.idStatements";
    return (
      <Heading
        id={id}
        className={className}
        lang={getMessageLocale(locale, label)}
      >
        {t(locale, label)}
      </Heading>
    );
  }

  const key =
    kind === "wallet"
      ? "user.profile.identity.statements.walletHeading"
      : "user.profile.identity.statements.heading";
  // Only English templates expect a possessive, including en-US fallback.
  const language = getMessageLocale(locale, key);
  const name =
    language === "en-US" || language === "en-GB"
      ? createPossessionStr(handle)
      : handle;

  return (
    // Preserve joined text (e.g. Japanese) when assistive tech flattens the bdi.
    <Heading
      id={id}
      className={className}
      lang={language}
      aria-label={t(language, key, { name })}
    >
      {tRich(language, key, {
        name: (
          <bdi key="name" dir="auto">
            {name}
          </bdi>
        ),
      })}
    </Heading>
  );
}
