import { DEFAULT_LOCALE } from "@/i18n/locales";
import {
  aiPinnedOpen,
  getAiPinnedCounts,
  getAiPinnedSnapshot,
  type AiPinnedEntry,
} from "@/lib/ai-page/pinned";
import AiPinnedContent from "./AiPinnedContent";
import AiPinnedPinning from "./AiPinnedPinning";
import AiPinnedView, { type AiPinnedRow } from "./AiPinnedView";
import { pinnedDisplayCopy, type PinnedDisplay } from "./pinnedCopy";
function displayOf(entry: AiPinnedEntry): PinnedDisplay {
  return {
    route: entry.route,
    images: entry.inputs.includes("image"),
    outputs: entry.outputs,
    cannotServe: entry.cannotServe,
    bytes: entry.bytes,
    files: entry.files,
    excluded: entry.license.territories?.excluded ?? [],
    hf: entry.hf
      ? { repo: entry.hf.repo, revision: entry.hf.revision.slice(0, 7) }
      : null,
  };
}
/**
 * One entry as the client table gets it. Only an open entry (permissive,
 * applying everywhere) carries its CIDs. A conditional entry's stay on the
 * server until the visitor accepts the license, and a territory-limited
 * entry's also until the files route finds the license applies in the
 * visitor's country, so neither is in the props or inline data.
 * @api Exported for the page's tests.
 */
export function aiPinnedRow(entry: AiPinnedEntry): AiPinnedRow {
  const hf = entry.hf;

  const open = aiPinnedOpen(entry);
  return {
    ...pinnedDisplayCopy(DEFAULT_LOCALE, displayOf(entry)),
    name: entry.name,
    model: entry.model,
    publisher: entry.publisher,
    engines: entry.engines,
    format: entry.quantization
      ? `${entry.format} · ${entry.quantization}`
      : entry.format,
    license: entry.license.name ?? entry.license.class,
    licenseUrl: entry.license.url,
    conditional: entry.license.class === "conditional",
    conditions: entry.license.summary,
    filesCid: open ? entry.filesCid : null,
    manifestCid: open ? entry.manifestCid : null,
    refusals: entry.refusalsRemoved,
    converted: entry.converted,
    sourceUrl: hf
      ? `https://huggingface.co/${hf.repo}/tree/${encodeURIComponent(hf.revision)}`
      : null,
  };
}

export default function AiPinnedPage() {
  const snapshot = getAiPinnedSnapshot();
  const counts = getAiPinnedCounts(snapshot);
  const { source, origin } = snapshot;
  const engines = [...new Set(snapshot.entries.flatMap((e) => e.engines))].sort(
    (a, b) => a.localeCompare(b, "en")
  );
  return (
    <AiPinnedContent
      counts={counts}
      source={{
        repository: source.repository,
        commit: source.commit,
        date: source.date,
      }}
      origin={{
        bytes: origin.bytes,
        files: origin.files,
        folders: origin.folders,
      }}
      other={snapshot.other}
      pinning={<AiPinnedPinning snapshot={snapshot} />}
    >
      <AiPinnedView
        rows={snapshot.entries.map(aiPinnedRow)}
        display={Object.fromEntries(
          snapshot.entries.map((entry) => [entry.name, displayOf(entry)])
        )}
        engines={engines}
      />
    </AiPinnedContent>
  );
}
