import "@/i18n/namespaces/user-collected-stats";
import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import { UserPageStatsTableScroll } from "@/components/user/stats/UserPageStatsTableShared";
import type { NFTLite } from "@/entities/INFT";
import CommonCardSkeleton from "@/components/utils/animation/CommonCardSkeleton";
import CommonTablePagination from "@/components/utils/table/paginator/CommonTablePagination";
import type { NextGenCollection } from "@/entities/INextgen";
import type { Transaction } from "@/entities/ITransaction";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import UserPageStatsActivityWalletFilter from "../filter/UserPageStatsActivityWalletFilter";
import type { UserPageStatsActivityWalletFilterType } from "../UserPageStatsActivityWallet.types";
import {
  getWalletActivityEmptyMessage,
  getWalletActivityMessage,
} from "../wallet-activity.messages";
import UserPageStatsActivityWalletTable from "./UserPageStatsActivityWalletTable";
export default function UserPageStatsActivityWalletTableWrapper({
  filter,
  profile,
  transactions,
  memes,
  memeLab,
  nextgenCollections,
  totalPages,
  page,
  isFirstLoading,
  loading,
  setPage,
  onActiveFilter,
  locale = DEFAULT_LOCALE,
}: {
  readonly filter: UserPageStatsActivityWalletFilterType;
  readonly profile: ApiIdentity;
  readonly transactions: Transaction[];
  readonly memes: NFTLite[];
  readonly memeLab: NFTLite[];
  readonly nextgenCollections: NextGenCollection[];
  readonly totalPages: number;
  readonly page: number;
  readonly isFirstLoading: boolean;
  readonly loading: boolean;
  readonly setPage: (page: number) => void;
  readonly onActiveFilter: (
    filter: UserPageStatsActivityWalletFilterType
  ) => void;
  readonly locale?: SupportedLocale | undefined;
}) {
  if (isFirstLoading) {
    return (
      <div className="tw-mt-2 tw-h-96 tw-w-full sm:tw-mt-4">
        <CommonCardSkeleton />
      </div>
    );
  }

  return (
    <div className="tw-mt-2 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.08] tw-bg-white/[0.04] lg:tw-mt-4">
      <div className="tw-mt-6 tw-inline-flex tw-w-full tw-items-center tw-justify-between tw-space-x-4 tw-px-4 sm:tw-px-6">
        <UserPageStatsActivityWalletFilter
          activeFilter={filter}
          setActiveFilter={onActiveFilter}
          locale={locale}
        />
        {loading && <CircleLoader />}
      </div>
      <div>
        {transactions.length ? (
          <div className="tw-flow-root">
            <UserPageStatsTableScroll
              label={getWalletActivityMessage(
                "user.collected.stats.walletActivity.tableCaption",
                undefined,
                locale
              )}
            >
              <UserPageStatsActivityWalletTable
                transactions={transactions}
                profile={profile}
                memes={memes}
                memeLab={memeLab}
                nextgenCollections={nextgenCollections}
                locale={locale}
              />
            </UserPageStatsTableScroll>
            {totalPages > 1 && (
              <CommonTablePagination
                currentPage={page}
                setCurrentPage={setPage}
                totalPages={totalPages}
                haveNextPage={page < totalPages}
                small={true}
                loading={loading}
              />
            )}
          </div>
        ) : (
          <output className="tw-block tw-px-4 tw-py-5 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500 sm:tw-px-6 sm:tw-leading-6">
            {getWalletActivityEmptyMessage(filter, locale)}
          </output>
        )}
      </div>
    </div>
  );
}
