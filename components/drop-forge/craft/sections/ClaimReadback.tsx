import { useId } from "react";
import { formatInteger } from "@/i18n/format";
import { useQuery } from "@tanstack/react-query";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import "@/i18n/namespaces/validator-files";
import "@/i18n/namespaces/provenance-explorer";
import { claimFiles, checkPublication } from "./claim-readback";

const labels = {
  image: "dropForge.craft.imageLabel",
  animation: "dropForge.craft.animationLabel",
  metadata: "dropForge.craft.metadataLabel",
} as const;

export default function ClaimReadback({
  claim,
}: Readonly<{ claim: MintingClaim }>) {
  const locale = useBrowserLocale();
  const files = claimFiles(claim);
  const heading = useId();
  const { data, isFetching, refetch, isError } = useQuery({
    queryKey: [
      "claim-readback",
      claim.contract,
      claim.claim_id,
      claim.name,
      files,
    ],
    queryFn: async ({ signal }) => {
      const results = [];
      for (const file of files) {
        if (signal.aborted) throw new Error("Canceled");
        results.push(await checkPublication(file, claim, signal));
      }
      return results;
    },
    enabled: files.every(
      (file) =>
        file.kind === "metadata" ||
        file.bytes === undefined ||
        file.bytes <= 5000000
    ),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  const unavailable = t(locale, "common.unavailable");
  let waiting = t(locale, "provenance.explorer.check.status.notChecked");
  let announcement = "";
  if (isFetching) {
    waiting = t(locale, "common.loading");
    announcement = waiting;
  } else if (isError) {
    waiting = unavailable;
  } else if (data) {
    const failed = data.some(
      (result) => result.downloaded === false || result.verified === false
    );
    const incomplete = data.some(
      (result) => result.block === null || result.verified === null
    );
    announcement = t(locale, "dropForge.actionDone");
    if (data.some((result) => result.block === "pending"))
      announcement = t(locale, "dropForge.actionPending");
    if (incomplete) announcement = unavailable;
    if (failed) announcement = t(locale, "dropForge.actionReadinessFailed");
  }
  const blockLabel = (block: number | "pending" | null) => {
    if (block === "pending") return t(locale, "dropForge.actionPending");
    return block === null ? unavailable : formatInteger(locale, block);
  };
  const outcome = (value: boolean | null | undefined) => {
    if (value === null || isError) return unavailable;
    if (value === undefined || isFetching) return waiting;
    return (
      <span className={value ? "tw-text-green-400" : "tw-text-red-400"}>
        {t(locale, value ? "common.yes" : "common.no")}
      </span>
    );
  };
  return (
    <section
      aria-labelledby={heading}
      aria-busy={isFetching}
      className="tw-mb-4 tw-rounded-lg tw-bg-iron-900 tw-p-4"
    >
      <div className="tw-mb-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <h3 id={heading} className="tw-m-0 tw-text-base">
          {t(locale, "dropForge.craft.statusLabel")}
        </h3>
        <span role="status" className="tw-sr-only">
          {announcement}
        </span>
        <button
          type="button"
          className="tw-rounded tw-border-0 tw-bg-iron-700 tw-px-3 tw-py-2 tw-text-sm tw-text-white aria-disabled:tw-opacity-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          aria-disabled={isFetching}
          onClick={() => {
            if (!isFetching) void refetch();
          }}
        >
          {t(locale, "dropForge.craft.checkFiles")}
        </button>
      </div>
      {isError && (
        <p role="alert">{t(locale, "dropForge.actionReadinessFailed")}</p>
      )}
      <div className="tw-grid tw-gap-3 md:tw-grid-cols-3">
        {files.map((file, index) => {
          const result = isFetching || isError ? undefined : data?.[index];
          return (
            <div key={file.kind} className="tw-text-sm">
              <div className="tw-mb-1 tw-font-medium">
                {t(locale, labels[file.kind])}
              </div>
              <dl className="tw-m-0 tw-grid tw-grid-cols-[1fr_auto] tw-gap-x-2 tw-gap-y-1 tw-text-iron-300">
                <dt>{t(locale, "dropForge.craft.arweaveBlock")}</dt>
                <dd className="tw-m-0">
                  {result ? blockLabel(result.block) : waiting}
                </dd>
                <dt>{t(locale, "dropForge.craft.downloaded")}</dt>
                <dd className="tw-m-0">{outcome(result?.downloaded)}</dd>
                <dt>
                  {file.kind === "metadata" ? (
                    t(locale, "dropForge.craft.matchesCard")
                  ) : (
                    <bdi>{t(locale, "validator.files.column.sha256")}</bdi>
                  )}
                </dt>
                <dd className="tw-m-0">{outcome(result?.verified)}</dd>
              </dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}
