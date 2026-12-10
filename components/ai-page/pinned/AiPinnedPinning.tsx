import { formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { LINK } from "@/components/validator-page/validatorStyles";
import type { AiPinnedSnapshot } from "@/lib/ai-page/pinned";
import AiCodeBlock from "../AiCodeBlock";
import AiCopyButton from "../AiCopyButton";
import { AI_CARD, AI_H2, AI_MUTED } from "../AiPageFrame";

const LOCALE = DEFAULT_LOCALE;
const KUBO_INSTALL = "https://docs.ipfs.tech/install/command-line/";

/**
 * The CIDs anyone may pin without accepting a license first: the registry
 * index, then the folder and manifest of every entry under a permissive
 * license. A folder two entries share is listed and sized once, whole.
 * @api Exported for the page's tests.
 */
export function aiPinnedPermissiveCids(snapshot: AiPinnedSnapshot) {
  const cids = new Set<string>([snapshot.source.indexCid]);
  const folders = new Map<string, number>();
  let entries = 0;
  for (const entry of snapshot.entries) {
    if (entry.license.class !== "permissive") {
      continue;
    }
    entries += 1;
    cids.add(entry.filesCid);
    cids.add(entry.manifestCid);
    folders.set(entry.filesCid, entry.folderBytes);
  }
  const bytes = [...folders.values()].reduce((sum, size) => sum + size, 0);
  return { cids: [...cids], entries, bytes };
}

/** "Pin them yourself": the steps to pin the permissive entries with Kubo. */
export default function AiPinnedPinning({
  snapshot,
  formatTotal,
}: {
  readonly snapshot: AiPinnedSnapshot;
  readonly formatTotal: (bytes: number) => string;
}) {
  const { cids, entries, bytes } = aiPinnedPermissiveCids(snapshot);
  const converted = snapshot.entries.filter((entry) => entry.converted).length;
  const step = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200";
  return (
    <section
      aria-labelledby="pinned-pin"
      className={`${AI_CARD} tw-mt-3 tw-flex tw-flex-col tw-gap-4 tw-p-4 sm:tw-p-5`}
    >
      <div className="tw-flex tw-flex-col tw-gap-1">
        <h2 id="pinned-pin" className={AI_H2}>
          {t(LOCALE, "ai.pinned.pin.title")}
        </h2>
        <p className={`${AI_MUTED} tw-m-0`}>
          {t(LOCALE, "ai.pinned.pin.lead")}
        </p>
        <p className={`${AI_MUTED} tw-m-0`}>
          {t(LOCALE, "ai.pinned.pin.disk")}
        </p>
      </div>
      <ol className="tw-m-0 tw-flex tw-list-decimal tw-flex-col tw-gap-4 tw-pl-5">
        <li className={step}>
          {t(LOCALE, "ai.pinned.pin.install")}{" "}
          <a
            href={KUBO_INSTALL}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            {t(LOCALE, "ai.pinned.pin.installLink")}
          </a>
        </li>
        <li className={step}>
          <div className="tw-flex tw-flex-col tw-gap-2">
            <span>{t(LOCALE, "ai.pinned.pin.init")}</span>
            <AiCodeBlock
              label={t(LOCALE, "ai.pinned.pin.terminal")}
              what={t(LOCALE, "ai.pinned.pin.initWhat")}
              code="ipfs init --profile server"
            />
            <span className={AI_MUTED}>{t(LOCALE, "ai.pinned.pin.path")}</span>
          </div>
        </li>
        <li className={step}>
          <div className="tw-flex tw-flex-col tw-gap-2">
            <span>{t(LOCALE, "ai.pinned.pin.daemon")}</span>
            <AiCodeBlock
              label={t(LOCALE, "ai.pinned.pin.terminal")}
              what={t(LOCALE, "ai.pinned.pin.daemonWhat")}
              code="ipfs daemon"
            />
          </div>
        </li>
        <li className={step}>
          <div className="tw-flex tw-flex-col tw-gap-2">
            <span>
              {t(LOCALE, "ai.pinned.pin.list", {
                count: formatNumber(LOCALE, cids.length),
                entries: formatNumber(LOCALE, entries),
                size: formatTotal(bytes),
              })}
            </span>
            <div>
              <AiCopyButton
                value={`${cids.join("\n")}\n`}
                text={t(LOCALE, "ai.pinned.pin.copy", {
                  count: formatNumber(LOCALE, cids.length),
                })}
                copiedText={t(LOCALE, "ai.pinned.copied")}
                label={t(LOCALE, "ai.pinned.pin.copyLabel")}
                failedText={t(LOCALE, "ai.pinned.copyFailed")}
              />
            </div>
          </div>
        </li>
        <li className={step}>
          <div className="tw-flex tw-flex-col tw-gap-2">
            <span>{t(LOCALE, "ai.pinned.pin.run")}</span>
            <AiCodeBlock
              label={t(LOCALE, "ai.pinned.pin.unix")}
              what={t(LOCALE, "ai.pinned.pin.commandWhat")}
              code="xargs -n1 ipfs pin add < cids.txt"
            />
            <AiCodeBlock
              label={t(LOCALE, "ai.pinned.pin.windows")}
              what={t(LOCALE, "ai.pinned.pin.commandWhat")}
              code="Get-Content cids.txt | ForEach-Object { ipfs pin add $_ }"
            />
          </div>
        </li>
      </ol>
      <p className={`${AI_MUTED} tw-m-0`}>{t(LOCALE, "ai.pinned.pin.one")}</p>
      <p className={`${AI_MUTED} tw-m-0`}>
        {t(LOCALE, "ai.pinned.pin.hfConverted", {
          count: formatNumber(LOCALE, converted),
        })}
      </p>
      <p className={`${AI_MUTED} tw-m-0`}>
        {t(LOCALE, "ai.pinned.pin.conditional")}
      </p>
    </section>
  );
}
