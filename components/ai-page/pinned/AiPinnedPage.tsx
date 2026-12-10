import { formatList, formatNumber, formatUtcDate } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import {
  getAiPinnedCounts,
  getAiPinnedSnapshot,
  type AiPinnedEntry,
} from "@/lib/ai-page/pinned";
import { LINK } from "@/components/validator-page/validatorStyles";
import ValidatorFold from "@/components/validator-page/ValidatorFold";
import AiCodeBlock from "../AiCodeBlock";
import AiCopyButton from "../AiCopyButton";
import AiPageFrame, { AI_CARD, AI_H2, AI_MUTED } from "../AiPageFrame";
import { formatAiFileSize } from "../formatAiFileSize";
import InlineText from "../InlineText";
import AiPinnedCid from "./AiPinnedCid";
import AiPinnedPinning from "./AiPinnedPinning";
import AiPinnedView, {
  type AiPinnedRow,
  type AiPinnedText,
} from "./AiPinnedView";

// Rendered on the server, in the locale the server renders.
const LOCALE = DEFAULT_LOCALE;
const TWO_DECIMALS = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const GITHUB = "https://github.com";
// Filled in the browser, per model.
const TERRITORIES_SLOT = "{territories}";
const SLOT = "\u0000";
// A 6529-ai deploy config that names the index this way.
const CONFIG_FILE = "deploy/aws/registry-cpu.toml";
// The manifest's file roles, as 6529-ai's FILE_ROLES lists them.
const FILE_ROLES = [
  "weights",
  "projector",
  "text-encoder",
  "vae",
  "tokenizer",
  "config",
  "chat-template",
  "license",
  "notice",
  "model-card",
  "conditions",
  "extra",
] as const;

function formatTotal(bytes: number): string {
  return bytes >= 1_000_000_000_000
    ? t(LOCALE, "ai.pinned.size.tb", {
        size: formatNumber(LOCALE, bytes / 1_000_000_000_000, TWO_DECIMALS),
      })
    : (formatAiFileSize(bytes) ?? "");
}

function does(entry: AiPinnedEntry): string {
  if (entry.route === "chat" && entry.inputs.includes("image")) {
    return t(LOCALE, "ai.pinned.does.chatImages");
  }
  if (entry.route) {
    return t(LOCALE, `ai.pinned.does.${entry.route}`);
  }
  if (entry.outputs.length === 0) {
    return t(LOCALE, "ai.pinned.does.nothing");
  }
  return t(LOCALE, "ai.pinned.does.other", {
    outputs: formatList(
      LOCALE,
      entry.outputs.map((output) =>
        t(LOCALE, `ai.pinned.output.${output}` as MessageKey)
      )
    ),
  });
}

/** "the European Union, the United Kingdom and South Korea". */
function territoryWords(excluded: readonly string[]): string | null {
  if (excluded.length === 0) {
    return null;
  }
  return formatList(
    LOCALE,
    excluded.map((code) =>
      t(LOCALE, `ai.pinned.territory.${code}` as MessageKey)
    )
  );
}

/**
 * One entry as the client table gets it. A conditional entry's CIDs stay
 * on the server: the files route sends them after the visitor accepts the
 * license, so they aren't in the page's props or its inline data.
 * @api Exported for the page's tests.
 */
export function aiPinnedRow(entry: AiPinnedEntry): AiPinnedRow {
  const hf = entry.hf;
  const excluded = entry.license.territories?.excluded ?? [];
  const open = entry.license.class === "permissive";
  return {
    name: entry.name,
    model: entry.model,
    publisher: entry.publisher,
    does: does(entry),
    engines: entry.engines,
    format: entry.quantization
      ? `${entry.format} · ${entry.quantization}`
      : entry.format,
    license: entry.license.name ?? entry.license.class,
    licenseUrl: entry.license.url,
    conditional: entry.license.class === "conditional",
    conditions: entry.license.summary,
    territories: territoryWords(excluded),
    size: formatAiFileSize(entry.bytes) ?? "",
    filesCid: open ? entry.filesCid : null,
    manifestCid: open ? entry.manifestCid : null,
    notServed:
      entry.cannotServe && entry.cannotServe !== "macOnly"
        ? t(LOCALE, `ai.pinned.why.${entry.cannotServe}`)
        : null,
    macOnly:
      entry.cannotServe === "macOnly"
        ? t(LOCALE, "ai.pinned.why.macOnly")
        : null,
    refusals: entry.refusalsRemoved,
    converted: entry.converted,
    source: hf
      ? t(LOCALE, "ai.pinned.detail.sourceValue", {
          repo: hf.repo,
          revision: hf.revision.slice(0, 7),
        })
      : null,
    sourceUrl: hf
      ? `https://huggingface.co/${hf.repo}/tree/${encodeURIComponent(hf.revision)}`
      : null,
    files: t(LOCALE, "ai.pinned.detail.filesCount", {
      count: formatNumber(LOCALE, entry.files),
    }),
  };
}

function viewText(): AiPinnedText {
  const k = (key: MessageKey) => t(LOCALE, key);
  return {
    label: k("ai.pinned.filter.label"),
    search: k("ai.pinned.filter.search"),
    serve: {
      label: k("ai.pinned.filter.serve"),
      any: k("ai.pinned.filter.serve.any"),
      yes: k("ai.pinned.filter.serve.yes"),
      no: k("ai.pinned.filter.serve.no"),
    },
    license: {
      label: k("ai.pinned.filter.license"),
      any: k("ai.pinned.filter.license.any"),
      permissive: k("ai.pinned.filter.license.permissive"),
      conditional: k("ai.pinned.filter.license.conditional"),
    },
    engine: {
      label: k("ai.pinned.filter.engine"),
      any: k("ai.pinned.filter.engine.any"),
    },
    count: t(LOCALE, "ai.pinned.filter.count", {
      shown: "{shown}",
      total: "{total}",
    }),
    clear: k("ai.pinned.filter.clear"),
    none: k("ai.pinned.filter.none"),
    table: {
      name: k("ai.pinned.table.name"),
      hf: k("ai.pinned.table.hf"),
      hfLabel: t(LOCALE, "ai.pinned.table.hfLabel", { name: "{name}" }),
      does: k("ai.pinned.table.does"),
      license: k("ai.pinned.table.license"),
      size: k("ai.pinned.table.size"),
      folder: k("ai.pinned.table.folder"),
      manifest: k("ai.pinned.table.manifest"),
      open: k("ai.pinned.table.open"),
    },
    badge: {
      conditional: k("ai.pinned.badge.conditional"),
      notServed: k("ai.pinned.badge.notServed"),
      macOnly: k("ai.pinned.badge.macOnly"),
      refusals: k("ai.pinned.badge.refusals"),
      territories: t(LOCALE, "ai.pinned.badge.territories", {
        territories: TERRITORIES_SLOT,
      }),
    },
    accept: {
      title: k("ai.pinned.accept.title"),
      body: t(LOCALE, "ai.pinned.accept.body", { license: "{license}" }),
      button: k("ai.pinned.accept.button"),
      short: k("ai.pinned.accept.short"),
      loading: k("ai.pinned.accept.loading"),
      failed: k("ai.pinned.accept.failed"),
    },
    notOffered: {
      body: t(LOCALE, "ai.pinned.notOffered.body", {
        territories: TERRITORIES_SLOT,
      }),
      hf: k("ai.pinned.notOffered.hf"),
      short: k("ai.pinned.notOffered.short"),
    },
    roles: Object.fromEntries(
      FILE_ROLES.map((role) => [
        role,
        t(LOCALE, `ai.pinned.role.${role}` as MessageKey),
      ])
    ),
    detail: {
      model: k("ai.pinned.detail.model"),
      format: k("ai.pinned.detail.format"),
      source: k("ai.pinned.detail.source"),
      converted: k("ai.pinned.detail.converted"),
      license: k("ai.pinned.detail.license"),
      conditions: k("ai.pinned.detail.conditions"),
      files: k("ai.pinned.detail.files"),
      loading: k("ai.pinned.detail.loading"),
      failed: k("ai.pinned.detail.failed"),
      file: k("ai.pinned.detail.file"),
      role: k("ai.pinned.detail.role"),
      cid: k("ai.pinned.detail.cid"),
    },
    copy: {
      copy: k("ai.pinned.copy"),
      copied: k("ai.pinned.copied"),
      failed: k("ai.pinned.copyFailed"),
    },
    copyLabel: t(LOCALE, "ai.pinned.copyLabel", {
      what: "{what}",
      name: "{name}",
    }),
    copyWhat: {
      folder: k("ai.pinned.copyWhat.folder"),
      manifest: k("ai.pinned.copyWhat.manifest"),
      file: k("ai.pinned.copyWhat.file"),
    },
    sizes: {
      gb: t(LOCALE, "ai.files.size.gb", { size: "{size}" }),
      mb: t(LOCALE, "ai.files.size.mb", { size: "{size}" }),
      kb: t(LOCALE, "ai.files.size.kb", { size: "{size}" }),
    },
  };
}

/** "As 6529-ai's deploy/aws/registry-cpu.toml writes it.", the file a link. */
function ConfigSource({ url }: { readonly url: string }) {
  const [before = "", after = ""] = t(LOCALE, "ai.pinned.index.configSource", {
    file: SLOT,
  }).split(SLOT);
  return (
    <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-500">
      {before}
      <a href={url} target="_blank" rel="noopener noreferrer" className={LINK}>
        {CONFIG_FILE}
      </a>
      {after}
    </p>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  readonly label: string;
  readonly value: string;
  readonly note?: string | undefined;
}) {
  return (
    <div className={`${AI_CARD} tw-flex tw-flex-col tw-gap-1 tw-p-4`}>
      <dt className="tw-text-xs tw-font-medium tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-text-2xl tw-font-semibold tw-tabular-nums tw-tracking-tight tw-text-iron-50">
        {value}
      </dd>
      {note && (
        <dd className="tw-m-0 tw-text-xs tw-tabular-nums tw-text-iron-500">
          {note}
        </dd>
      )}
    </div>
  );
}

/**
 * /ai/models/pinned: every model 6529 has pinned on its IPFS origin for
 * 6529 AI, from a snapshot of the public 6529-ai repository: the counts,
 * the registry index's CID, then the entries in a table that opens to
 * each one's files, and the folders the registry leaves out.
 */
export default function AiPinnedPage() {
  const snapshot = getAiPinnedSnapshot();
  const counts = getAiPinnedCounts(snapshot);
  const { source, origin } = snapshot;
  const engines = [...new Set(snapshot.entries.flatMap((e) => e.engines))].sort(
    (a, b) => a.localeCompare(b, "en")
  );
  const commitUrl = `${GITHUB}/${source.repository}/tree/${source.commit}`;
  const registryUrl = `${GITHUB}/${source.repository}/tree/${source.commit}/pins/registry`;
  const leftOutUrl = `${GITHUB}/${source.repository}/blob/${source.commit}/pins/registry/left-out.tsv`;
  const copy = {
    copy: t(LOCALE, "ai.pinned.copy"),
    copied: t(LOCALE, "ai.pinned.copied"),
    failed: t(LOCALE, "ai.pinned.copyFailed"),
  };
  return (
    <AiPageFrame
      current="models"
      wide
      eyebrow={t(LOCALE, "ai.pinned.eyebrow")}
      title={t(LOCALE, "ai.pinned.title")}
      lead={t(LOCALE, "ai.pinned.lead")}
    >
      <dl className="tw-m-0 tw-mt-6 tw-grid tw-grid-cols-2 tw-gap-3 lg:tw-grid-cols-4">
        <Stat
          label={t(LOCALE, "ai.pinned.stat.entries")}
          value={formatNumber(LOCALE, counts.entries)}
        />
        <Stat
          label={t(LOCALE, "ai.pinned.stat.serves")}
          value={formatNumber(LOCALE, counts.serves)}
        />
        <Stat
          label={t(LOCALE, "ai.pinned.stat.conditional")}
          value={formatNumber(LOCALE, counts.conditional)}
        />
        <Stat
          label={t(LOCALE, "ai.pinned.stat.origin")}
          value={formatTotal(origin.bytes)}
          note={t(LOCALE, "ai.pinned.stat.originNote", {
            files: formatNumber(LOCALE, origin.files),
            folders: formatNumber(LOCALE, origin.folders),
          })}
        />
      </dl>

      <section
        aria-labelledby="pinned-index"
        className={`${AI_CARD} tw-mt-3 tw-flex tw-flex-col tw-gap-3 tw-p-4 sm:tw-p-5`}
      >
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
          <h2 id="pinned-index" className={AI_H2}>
            {t(LOCALE, "ai.pinned.index.title")}
          </h2>
          <AiCopyButton
            value={source.indexCid}
            text={t(LOCALE, "ai.pinned.index.copy")}
            copiedText={copy.copied}
            label={t(LOCALE, "ai.pinned.index.copyLabel")}
            failedText={copy.failed}
          />
        </div>
        <code className="tw-block tw-break-all tw-rounded-lg tw-bg-iron-900 tw-px-3 tw-py-2.5 tw-font-mono tw-text-sm tw-text-iron-50">
          {source.indexCid}
        </code>
        <p className={`${AI_MUTED} tw-m-0`}>
          {t(LOCALE, "ai.pinned.index.body")}
        </p>
        <AiCodeBlock
          label={t(LOCALE, "ai.pinned.index.config")}
          what={t(LOCALE, "ai.pinned.index.configWhat")}
          code={`[registry]\nindex = "${source.indexCid}"`}
        />
        <ConfigSource
          url={`${GITHUB}/${source.repository}/blob/${source.commit}/${CONFIG_FILE}`}
        />
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-500">
          {t(LOCALE, "ai.pinned.source", {
            repository: source.repository,
            commit: source.commit.slice(0, 7),
            date: formatUtcDate(LOCALE, source.date),
          })}{" "}
          <a
            href={commitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            GitHub
          </a>
          {" · "}
          <a
            href={registryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            pins/registry
          </a>
        </p>
      </section>

      <AiPinnedPinning snapshot={snapshot} formatTotal={formatTotal} />

      <div className="tw-mt-6">
        <ValidatorFold
          id="how-to-read"
          title={t(LOCALE, "ai.pinned.notes")}
          small
        >
          <ul className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-pl-5">
            {[
              t(LOCALE, "ai.pinned.notes.cids"),
              t(LOCALE, "ai.pinned.notes.serves", {
                notServed: formatNumber(LOCALE, counts.notServed),
                pytorch: formatNumber(LOCALE, counts.pytorch),
                noRoute: formatNumber(LOCALE, counts.noRoute),
                engineStops: formatNumber(LOCALE, counts.engineStops),
              }),
              t(LOCALE, "ai.pinned.notes.conditional"),
              t(LOCALE, "ai.pinned.notes.refusals", {
                count: formatNumber(LOCALE, counts.refusalsRemoved),
              }),
              t(LOCALE, "ai.pinned.notes.audit"),
            ].map((line) => (
              <li key={line} className={`${AI_MUTED} marker:tw-text-iron-600`}>
                <InlineText text={line} />
              </li>
            ))}
          </ul>
        </ValidatorFold>
      </div>

      <div className="tw-mt-6 tw-min-w-0">
        <AiPinnedView
          rows={snapshot.entries.map(aiPinnedRow)}
          engines={engines}
          text={viewText()}
        />
      </div>

      {snapshot.other.length > 0 && (
        <section aria-labelledby="pinned-other" className="tw-mt-12">
          <h2 id="pinned-other" className={AI_H2}>
            {t(LOCALE, "ai.pinned.other.title")}
          </h2>
          <p className={`${AI_MUTED} tw-mb-4 tw-mt-2`}>
            {t(LOCALE, "ai.pinned.other.lead")}{" "}
            <a
              href={leftOutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK}
            >
              left-out.tsv
            </a>
          </p>
          <ul className="tw-m-0 tw-grid tw-list-none tw-gap-3 tw-p-0 md:tw-grid-cols-2">
            {snapshot.other.map((folder) => (
              <li
                key={folder.folder}
                className={`${AI_CARD} tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5 tw-p-4`}
              >
                <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2">
                  <span className="tw-break-all tw-font-mono tw-text-[13px] tw-font-medium tw-text-iron-50">
                    {folder.folder}
                  </span>
                  <span className="tw-text-xs tw-tabular-nums tw-text-iron-400">
                    {t(LOCALE, "ai.pinned.detail.filesCount", {
                      count: formatNumber(LOCALE, folder.files),
                    })}{" "}
                    · {formatAiFileSize(folder.bytes)}
                  </span>
                </div>
                {folder.dirCid ? (
                  <AiPinnedCid
                    cid={folder.dirCid}
                    text={copy}
                    label={t(LOCALE, "ai.pinned.copyLabel", {
                      what: t(LOCALE, "ai.pinned.copyWhat.folder"),
                      name: folder.folder,
                    })}
                  />
                ) : (
                  <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                    {t(LOCALE, "ai.pinned.other.incomplete")}
                  </span>
                )}
                <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400">
                  {t(LOCALE, `ai.pinned.other.${folder.reason}`)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AiPageFrame>
  );
}
