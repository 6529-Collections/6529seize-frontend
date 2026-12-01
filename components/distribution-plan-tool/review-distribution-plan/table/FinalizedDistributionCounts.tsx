import Button from "@/components/utils/button/Button";
import { normalizeDistributionPhase } from "@/components/drop-forge/craft/craft-claim-helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import {
  getMemesMintingAirdrops,
  getMemesMintingAllowlists,
} from "@/services/api/memes-minting-claims-api";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import styles from "./ReviewDistributionPlanTable.module.css";

const phases = [
  { key: "phase0", number: 0, aliases: ["phase0", "0"] },
  { key: "phase1", number: 1, aliases: ["phase1", "1"] },
  { key: "phase2", number: 2, aliases: ["phase2", "2"] },
  { key: "public", number: null, aliases: ["public", "publicphase"] },
] as const;

export function FinalizedDistributionCounts({
  claim,
}: Readonly<{ claim: number }>) {
  const locale = useBrowserLocale();
  const totals = useQuery({
    queryKey: ["emma-finalized-distribution-counts", claim],
    queryFn: async () => {
      const [airdrops, allowlists] = await Promise.all([
        getMemesMintingAirdrops(claim),
        getMemesMintingAllowlists(claim),
      ]);
      return { airdrops, allowlists };
    },
    refetchOnMount: "always",
  });

  function count(value: number, unit: "card" | "spot" | "wallet") {
    const suffix =
      selectPluralCategory(locale, value) === "one" ? "One" : "Other";
    return t(locale, `emma.review.${unit}${suffix}`, {
      count: formatInteger(locale, value),
    });
  }

  const heading = t(locale, "emma.review.finalizedCounts");
  const data = totals.data;
  const cell = "tw-break-words tw-px-2 tw-py-2.5 tw-align-top sm:tw-px-3";
  const countCell = `${cell} tw-text-right tw-tabular-nums`;
  let content;
  if (totals.isError) {
    content = (
      <div className="tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-error">
          {t(locale, "emma.review.finalCountsError")}
        </p>
        <Button
          variant="secondary"
          size="sm"
          loading={totals.isFetching}
          onClick={() => void totals.refetch()}
        >
          {t(locale, "emma.review.retryFinalCounts")}
        </Button>
      </div>
    );
  } else if (totals.isFetching || !data) {
    content = (
      <output className="tw-text-sm tw-text-iron-400">
        {t(locale, "emma.review.loadingFinalCounts")}
      </output>
    );
  } else {
    content = (
      <table
        aria-label={heading}
        className={clsx(
          styles["fixedLayout"],
          styles["finalizedCounts"],
          "tw-mt-2 tw-border-collapse tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 tw-text-left tw-text-xs"
        )}
      >
        <thead className="tw-bg-iron-800 tw-text-iron-300">
          <tr>
            <th scope="col" className={`${cell} tw-w-1/4 tw-font-medium`}>
              {t(locale, "emma.review.countPhase")}
            </th>
            <th scope="col" className={`${countCell} tw-font-medium`}>
              {t(locale, "emma.review.countAirdrops")}
            </th>
            <th scope="col" className={`${countCell} tw-font-medium`}>
              {t(locale, "emma.review.countAllowlist")}
            </th>
          </tr>
        </thead>
        <tbody className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/5">
          {phases.map(({ key, number, aliases }) => {
            const phaseNames: readonly string[] = aliases;
            const airdrop = data.airdrops.find(({ phase }) =>
              phaseNames.includes(normalizeDistributionPhase(phase))
            );
            const allowlist = data.allowlists.find(({ phase }) =>
              phaseNames.includes(normalizeDistributionPhase(phase))
            );
            return (
              <tr key={key}>
                <th
                  scope="row"
                  className={`${cell} tw-font-medium tw-text-iron-100`}
                >
                  {number === null
                    ? t(locale, "emma.review.countPublic")
                    : t(locale, "emma.review.countPhaseNumber", {
                        number: formatInteger(locale, number),
                      })}
                </th>
                <td className={countCell}>
                  <strong className="tw-font-semibold tw-text-iron-100">
                    {count(airdrop?.total ?? 0, "card")}
                  </strong>
                  <span className="tw-block tw-text-iron-300">
                    {count(airdrop?.addresses ?? 0, "wallet")}
                  </span>
                </td>
                <td className={countCell}>
                  {number === null && !allowlist ? (
                    "—"
                  ) : (
                    <>
                      <strong className="tw-font-semibold tw-text-iron-100">
                        {count(allowlist?.total ?? 0, "spot")}
                      </strong>
                      <span className="tw-block tw-text-iron-300">
                        {count(allowlist?.addresses ?? 0, "wallet")}
                      </span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }
  return (
    <div className="tw-mt-4">
      <h4 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100">
        {heading}
      </h4>
      {content}
    </div>
  );
}
