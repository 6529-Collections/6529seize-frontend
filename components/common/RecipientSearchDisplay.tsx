import type { CommunityMemberMinimal } from "@/entities/IProfile";
import { formatInteger, formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/transfer";
import { t as translate } from "@/i18n/messages";
import { faAnglesDown, faAnglesUp } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  ChevronRightIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import TransferIdentity from "../nft-transfer/TransferIdentity";
import TransferModalPfp from "../nft-transfer/TransferModalPfp";
import {
  displayWalletAddress,
  type EnsVerificationNote,
  getEnsVerificationNoteText,
} from "./recipientSelectorEns";

export default function RecipientSearchDisplay({
  transferLayout,
  query,
  setQuery,
  searchStatusText,
  searchPending,
  results,
  onPick,
  resultsListRef,
  resultsHasOverflow,
  resultsAtEnd,
  searchInputRef,
  placeholder,
  autoFocus,
  label,
  locale,
  ensNote,
}: {
  readonly transferLayout: boolean;
  readonly query: string;
  readonly setQuery: (v: string) => void;
  readonly searchStatusText: string;
  readonly searchPending: boolean;
  /** Why an ENS query could not be matched to a result, if it could not. */
  readonly ensNote: EnsVerificationNote | null;
  readonly results: CommunityMemberMinimal[];
  readonly onPick: (r: CommunityMemberMinimal) => void;
  readonly resultsListRef: React.RefObject<HTMLDivElement | null>;
  readonly resultsHasOverflow: boolean;
  readonly resultsAtEnd: boolean;
  readonly searchInputRef: React.RefObject<HTMLInputElement | null>;
  readonly placeholder?: string;
  readonly autoFocus: boolean;
  readonly label: string;
  readonly locale: SupportedLocale;
}) {
  return (
    <>
      <div className="tw-relative">
        {transferLayout && (
          <MagnifyingGlassIcon
            aria-hidden="true"
            className="tw-pointer-events-none tw-absolute tw-start-3 tw-top-3.5 tw-size-5 tw-text-iron-300"
          />
        )}
        <input
          autoFocus={autoFocus}
          type="text"
          aria-label={label}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            placeholder ??
            translate(locale, "recipientSelector.search.placeholder")
          }
          className={
            transferLayout
              ? "tw-h-12 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-950 tw-py-2 tw-pe-3 tw-ps-10 tw-text-sm tw-text-white tw-placeholder-iron-400 focus:tw-border-primary-400 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400"
              : "tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-px-4 tw-py-2 tw-text-sm tw-text-white tw-placeholder-iron-500 tw-transition-all focus:tw-border-primary-500 focus:tw-bg-iron-950 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-500"
          }
          ref={searchInputRef}
        />
      </div>
      <div
        aria-live="polite"
        aria-atomic="true"
        aria-busy={searchPending}
        className={
          transferLayout
            ? "tw-text-xs tw-text-iron-300"
            : "tw-text-[10px] tw-font-bold tw-uppercase tw-tracking-wider tw-text-iron-500"
        }
      >
        {searchStatusText}
      </div>
      {ensNote !== null && (
        <p
          role="status"
          className="tw-m-0 tw-text-xs tw-leading-5 tw-text-amber-300"
        >
          {getEnsVerificationNoteText(locale, ensNote)}
        </p>
      )}
      <div
        ref={resultsListRef}
        className={
          transferLayout
            ? "tw-max-h-[40dvh] tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-iron-700 tw-overflow-y-auto tw-rounded-lg tw-bg-iron-900"
            : "tw-[scrollbar-gutter:stable] tw-min-h-0 tw-flex-1 tw-space-y-2 tw-overflow-auto tw-pr-3 tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-white/10 hover:tw-scrollbar-thumb-white/20"
        }
      >
        {results.map((r) => (
          <button
            key={r.profile_id ?? r.wallet}
            type="button"
            onClick={() => onPick(r)}
            className={
              transferLayout
                ? "tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-border-0 tw-bg-transparent tw-p-3 tw-text-start hover:tw-bg-iron-800 focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-300"
                : "tw-flex tw-w-full tw-items-center tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-transparent tw-bg-iron-900/50 tw-p-3 tw-text-left tw-transition-all hover:tw-border-iron-700 hover:tw-bg-iron-800"
            }
          >
            {transferLayout ? (
              <span className="tw-min-w-0">
                <TransferIdentity profile={r} locale={locale} />
                {ensNote !== null && r.wallet && (
                  <bdi
                    dir="ltr"
                    className="tw-mt-1 tw-block tw-break-all tw-font-mono tw-text-xs tw-text-iron-200"
                  >
                    {displayWalletAddress(r.wallet)}
                  </bdi>
                )}
              </span>
            ) : (
              <>
                <TransferModalPfp
                  src={r.pfp}
                  alt={[r.display, r.handle, r.wallet].find(Boolean) ?? ""}
                  level={r.level}
                />
                <div className="tw-min-w-0 tw-flex-1">
                  <div className="tw-truncate tw-text-sm tw-font-bold tw-text-white">
                    {[r.handle, r.display].find(Boolean)}
                  </div>
                  <div className="tw-truncate tw-text-[11px] tw-font-medium tw-text-iron-400">
                    {translate(locale, "recipientSelector.profileStats", {
                      tdh: formatNumber(locale, r.tdh),
                      level: formatInteger(locale, r.level),
                    })}
                  </div>
                  {ensNote !== null && r.wallet && (
                    <div className="tw-break-all tw-font-mono tw-text-[11px] tw-text-iron-300">
                      {displayWalletAddress(r.wallet)}
                    </div>
                  )}
                </div>
              </>
            )}
            {transferLayout && (
              <ChevronRightIcon
                aria-hidden="true"
                className="tw-size-4 tw-shrink-0 tw-text-iron-300 rtl:tw-rotate-180"
              />
            )}
          </button>
        ))}
      </div>
      {resultsHasOverflow && (
        <div className="tw-text-center tw-text-xs tw-text-iron-500">
          <FontAwesomeIcon icon={resultsAtEnd ? faAnglesUp : faAnglesDown} />{" "}
          {translate(locale, "recipientSelector.scrollForMore")}
        </div>
      )}
    </>
  );
}
