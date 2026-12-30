"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/token-picker";
import { useMemo } from "react";
import { useMinWidth } from "@/hooks/useMinWidth";

import type { VirtualizedTokenListProps } from "./types";

import { getTotalCount } from "./utils";
import { VirtualizedTokenListContent } from "./VirtualizedTokenListContent";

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
  const isLargeWidth = useMinWidth(1024);
  const isMediumWidth = useMinWidth(768);
  const smallColumns = isMediumWidth ? 2 : 1;
  const responsiveColumns = isLargeWidth ? 3 : smallColumns;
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
