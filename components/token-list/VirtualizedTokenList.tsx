"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/token-picker";
import { useMemo } from "react";
import { createBreakpoint } from "react-use";

import type { VirtualizedTokenListProps } from "./types";

import { getTotalCount } from "./utils";
import { VirtualizedTokenListContent } from "./VirtualizedTokenListContent";

const useBreakpoint = createBreakpoint({ LG: 1024, MD: 768, S: 0 });

export function VirtualizedTokenList({
  contractAddress,
  chain,
  ranges,
  scrollKey,
  overscan,
  renderTokenExtra,
  action,
  className,
  scrollContainerClassName,
  rowClassName,
  footerContent,
  footerClassName,
  emptyState,
  onEndReached,
  endReachedOffset,
  layout = "list",
  columns: columnsProp,

  tokens,
}: Readonly<VirtualizedTokenListProps>) {
  const locale = useBrowserLocale();
  const resolvedEmptyState =
    emptyState === undefined ? (
      <div className="tw-text-sm tw-text-iron-300">
        {t(locale, "tokenPicker.list.noTokensAvailable")}
      </div>
    ) : (
      emptyState
    );
  const breakpoint = useBreakpoint();
  const responsiveColumns =
    breakpoint === "LG" ? 3 : breakpoint === "MD" ? 2 : 1;
  const columns = columnsProp ?? responsiveColumns;

  const totalCount = useMemo(
    () => getTotalCount(ranges, tokens),
    [ranges, tokens]
  );

  return (
    <VirtualizedTokenListContent
      key={scrollKey}
      contractAddress={contractAddress}
      chain={chain}
      ranges={ranges}
      scrollKey={scrollKey}
      totalCount={totalCount}
      overscan={overscan}
      renderTokenExtra={renderTokenExtra}
      action={action}
      className={className}
      scrollContainerClassName={scrollContainerClassName}
      rowClassName={rowClassName}
      footerContent={footerContent}
      footerClassName={footerClassName}
      onEndReached={onEndReached}
      endReachedOffset={endReachedOffset}
      emptyState={resolvedEmptyState}
      layout={layout}
      columns={columns}
      tokens={tokens}
    />
  );
}
