import "@/i18n/namespaces/provenance-governance";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { describeAction, type Action } from "@/lib/provenance-core/actions";
import { zeroAddress } from "viem";

// Identifiers, addresses and version numbers are copied exactly for comparison.
// Publisher-only calls and embedded schema documents cannot enter a Safe plan.
function draftTranslation(
  locale: SupportedLocale,
  action: Action
): string | null {
  switch (action.kind) {
    case "registerCanonicalization":
      return t(locale, "provenance.governance.calls.registerCanonicalization", {
        literal: action.literal,
      });
    case "registerRecordType":
      return t(locale, "provenance.governance.calls.registerRecordType", {
        literal: action.literal,
      });
    case "registerSchema":
      return action.document === "0x"
        ? t(locale, "provenance.governance.calls.registerSchema", {
            literal: action.literal,
          })
        : null;
    case "deleteVersion":
      return t(locale, "provenance.governance.calls.deleteVersion", {
        version: action.version,
        subjectId: action.subjectId,
      });
    case "deleteVersions":
      return t(locale, "provenance.governance.calls.deleteVersions", {
        fromVersion: action.fromVersion,
        toVersion: action.toVersion,
        subjectId: action.subjectId,
      });
    case "deleteSubject":
      return t(locale, "provenance.governance.calls.deleteSubject", {
        subjectId: action.subjectId,
      });
    case "setPublisher":
      return t(
        locale,
        action.authorized
          ? "provenance.governance.calls.authorizePublisher"
          : "provenance.governance.calls.revokePublisher",
        { publisher: action.publisher }
      );
    case "transferOwnership":
      return action.newOwner === zeroAddress
        ? t(locale, "provenance.governance.calls.cancelOwnership")
        : t(locale, "provenance.governance.calls.transferOwnership", {
            newOwner: action.newOwner,
          });
    case "acceptOwnership":
      return t(locale, "provenance.governance.kind.acceptOwnership");
    case "freeze":
      return t(locale, "provenance.governance.calls.freeze");
    case "declareSuccessor":
      return t(locale, "provenance.governance.calls.declareSuccessor", {
        successor: action.successor,
      });
    case "openRelease":
    case "publish":
    case "sealRelease":
      return null;
  }
}

// Keep the core's exact plan text legible beside any draft-only translation.
export default function DraftCallSummary({
  action,
  locale,
}: {
  readonly action: Action;
  readonly locale: SupportedLocale;
}) {
  const canonical = describeAction(action);
  const translation =
    locale === DEFAULT_LOCALE ? null : draftTranslation(locale, action);
  return (
    <span
      className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-[overflow-wrap:anywhere]"
      translate="no"
    >
      <span lang={DEFAULT_LOCALE}>{canonical}</span>
      {translation && translation !== canonical ? (
        <span lang={locale} className="tw-text-iron-300">
          {translation}
        </span>
      ) : null}
    </span>
  );
}
