import { useQuery } from "@tanstack/react-query";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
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
        signal.throwIfAborted();
        results.push(await checkPublication(file, claim, signal));
      }
      return results;
    },
    enabled: files.every((file) => (file.bytes ?? 0) <= 5000000),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  const checkKey = data ? "browserConnector.tx.check.again" : "media.download";
  const blockLabel = (block: number | "pending" | null) => {
    if (block === "pending") return t(locale, "dropForge.actionPending");
    return block ?? t(locale, "common.unavailable");
  };
  const outcome = (value: boolean | undefined) => {
    if (value === undefined || isFetching) return "—";
    return (
      <span className={value ? "tw-text-green-400" : "tw-text-red-400"}>
        {t(locale, value ? "common.yes" : "common.no")}
      </span>
    );
  };
  return (
    <section
      aria-live="polite"
      className="tw-mb-4 tw-rounded-lg tw-bg-iron-900 tw-p-4"
    >
      <div className="tw-mb-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <strong>Arweave · {t(locale, "dropForge.craft.statusLabel")}</strong>
        <button
          type="button"
          className="tw-rounded tw-border-0 tw-bg-iron-700 tw-px-3 tw-py-2 tw-text-sm tw-text-white"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          {t(locale, isFetching ? "common.loading" : checkKey)}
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
                <dt>{t(locale, "dropForge.feedback.statusPublished")}</dt>
                <dd className="tw-m-0">
                  {t(
                    locale,
                    /^[\w-]{43}$/.test(file.id) ? "common.yes" : "common.no"
                  )}
                </dd>
                <dt>{t(locale, "profileCms.walletGallery.blockNumber")}</dt>
                <dd className="tw-m-0">
                  {result ? blockLabel(result.block) : "—"}
                </dd>
                <dt>{t(locale, "media.download")}</dt>
                <dd className="tw-m-0">{outcome(result?.downloaded)}</dd>
                <dt>
                  {file.kind === "metadata" ? (
                    <bdi>
                      #{claim.claim_id} · {claim.name}
                    </bdi>
                  ) : (
                    "SHA-256"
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
