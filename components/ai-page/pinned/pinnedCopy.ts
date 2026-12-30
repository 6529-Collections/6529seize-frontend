import { formatList, formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import type { AiPinnedEntry } from "@/lib/ai-page/pinned";
import type { AiPinnedText } from "./AiPinnedView";
import { formatAiFileSize } from "../formatAiFileSize";
export type PinnedDisplay = Pick<
  AiPinnedEntry,
  "route" | "outputs" | "cannotServe" | "bytes" | "files" | "hf"
> & { readonly images: boolean; readonly excluded: readonly string[] };
const TWO_DECIMALS = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
// Filled in the browser, per model.
const TERRITORIES_SLOT = "{territories}";
const COUNTRY_SLOT = "{country}";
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

export function formatTotal(locale: MessageLocale, bytes: number): string {
  return bytes >= 1_000_000_000_000
    ? t(locale, "ai.pinned.size.tb", {
        size: formatNumber(locale, bytes / 1_000_000_000_000, TWO_DECIMALS),
      })
    : (formatAiFileSize(bytes, locale) ?? "");
}

function does(locale: MessageLocale, entry: PinnedDisplay): string {
  if (entry.route === "chat" && entry.images) {
    return t(locale, "ai.pinned.does.chatImages");
  }
  if (entry.route) {
    return t(locale, `ai.pinned.does.${entry.route}`);
  }
  if (entry.outputs.length === 0) {
    return t(locale, "ai.pinned.does.nothing");
  }
  return t(locale, "ai.pinned.does.other", {
    outputs: formatList(
      locale,
      entry.outputs.map((output) =>
        t(locale, `ai.pinned.output.${output}` as MessageKey)
      )
    ),
  });
}

/** "the European Union, the United Kingdom and South Korea". */
function territoryWords(
  locale: MessageLocale,
  excluded: readonly string[]
): string | null {
  if (excluded.length === 0) {
    return null;
  }
  return formatList(
    locale,
    excluded.map((code) =>
      t(locale, `ai.pinned.territory.${code}` as MessageKey)
    )
  );
}

export function pinnedDisplayCopy(locale: MessageLocale, entry: PinnedDisplay) {
  const { hf, excluded } = entry;
  return {
    does: does(locale, entry),
    territories: territoryWords(locale, excluded),
    size: formatAiFileSize(entry.bytes, locale) ?? "",
    notServed:
      entry.cannotServe && entry.cannotServe !== "macOnly"
        ? t(locale, `ai.pinned.why.${entry.cannotServe}`)
        : null,
    macOnly:
      entry.cannotServe === "macOnly"
        ? t(locale, "ai.pinned.why.macOnly")
        : null,
    source: hf
      ? t(locale, "ai.pinned.detail.sourceValue", {
          repo: hf.repo,
          revision: hf.revision.slice(0, 7),
        })
      : null,
    files: t(locale, "ai.pinned.detail.filesCount", {
      count: formatNumber(locale, entry.files),
    }),
  };
}
export function viewText(locale: MessageLocale): AiPinnedText {
  const k = (key: MessageKey) => t(locale, key);
  return {
    locale,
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
    count: t(locale, "ai.pinned.filter.count", {
      shown: "{shown}",
      total: "{total}",
    }),
    clear: k("ai.pinned.filter.clear"),
    none: k("ai.pinned.filter.none"),
    table: {
      name: k("ai.pinned.table.name"),
      hf: k("ai.pinned.table.hf"),
      hfLabel: t(locale, "ai.pinned.table.hfLabel", { name: "{name}" }),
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
      territories: t(locale, "ai.pinned.badge.territories", {
        territories: TERRITORIES_SLOT,
      }),
    },
    accept: {
      title: k("ai.pinned.accept.title"),
      body: t(locale, "ai.pinned.accept.body", { license: "{license}" }),
      button: k("ai.pinned.accept.button"),
      short: k("ai.pinned.accept.short"),
      loading: k("ai.pinned.accept.loading"),
      failed: k("ai.pinned.accept.failed"),
    },
    notOffered: {
      body: t(locale, "ai.pinned.notOffered.body", {
        territories: TERRITORIES_SLOT,
        country: COUNTRY_SLOT,
      }),
      unknown: t(locale, "ai.pinned.notOffered.unknown", {
        territories: TERRITORIES_SLOT,
      }),
      failed: k("ai.pinned.notOffered.failed"),
      counted: t(locale, "ai.pinned.notOffered.counted", {
        country: COUNTRY_SLOT,
        group: "{group}",
      }),
      groups: Object.fromEntries(
        (["EU", "GB", "US"] as const).map((code) => [
          code,
          t(locale, `ai.pinned.territory.${code}`),
        ])
      ),
      hf: k("ai.pinned.notOffered.hf"),
      short: k("ai.pinned.notOffered.short"),
    },
    where: {
      short: k("ai.pinned.where.short"),
      retry: k("ai.pinned.where.retry"),
      checking: k("ai.pinned.where.checking"),
      here: t(locale, "ai.pinned.where.here", { country: COUNTRY_SLOT }),
    },
    roles: Object.fromEntries(
      FILE_ROLES.map((role) => [
        role,
        t(locale, `ai.pinned.role.${role}` as MessageKey),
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
    copyLabel: t(locale, "ai.pinned.copyLabel", {
      what: "{what}",
      name: "{name}",
    }),
    copyWhat: {
      folder: k("ai.pinned.copyWhat.folder"),
      manifest: k("ai.pinned.copyWhat.manifest"),
      file: k("ai.pinned.copyWhat.file"),
    },
    sizes: {
      gb: t(locale, "ai.files.size.gb", { size: "{size}" }),
      mb: t(locale, "ai.files.size.mb", { size: "{size}" }),
      kb: t(locale, "ai.files.size.kb", { size: "{size}" }),
    },
  };
}
