import type { ReactNode } from "react";

import { formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { LINK } from "@/components/validator-page/validatorStyles";
import { aiPinnedOpen, type AiPinnedSnapshot } from "@/lib/ai-page/pinned";
import AiCodeBlock from "../AiCodeBlock";
import AiCopyButton from "../AiCopyButton";
import { AI_CARD, AI_H2, AI_MUTED } from "../AiPageFrame";

const LOCALE = DEFAULT_LOCALE;
const KUBO_INSTALL = "https://docs.ipfs.tech/install/command-line/";

/**
 * The CIDs anyone may pin without accepting a license first: the folder
 * and manifest of every entry whose license is permissive and applies
 * everywhere. A folder two entries share is listed and sized once, whole.
 * The registry index isn't among them: it lists every entry's CIDs.
 * @api Exported for the page's tests.
 */
export function aiPinnedPermissiveCids(snapshot: AiPinnedSnapshot) {
  const cids = new Set<string>();
  const folders = new Map<string, number>();
  let entries = 0;
  for (const entry of snapshot.entries) {
    if (!aiPinnedOpen(entry)) {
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

type Command = {
  readonly label: string;
  readonly code: string;
  /** False for a command to type: copying it would replace the clipboard. */
  readonly copy?: boolean;
};

/** One numbered step: its words, then a block for each command. */
function Step({
  text,
  what,
  commands = [],
  children,
}: {
  readonly text: string;
  readonly what?: string;
  readonly commands?: readonly Command[];
  readonly children?: ReactNode;
}) {
  return (
    <li className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
      <div className="tw-flex tw-flex-col tw-gap-2">
        <span>{text}</span>
        {children}
        {commands.map(({ label, code, copy = true }) => (
          <AiCodeBlock
            key={code}
            label={label}
            what={what}
            code={code}
            copy={copy}
          />
        ))}
      </div>
    </li>
  );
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
  const k = (key: MessageKey) => t(LOCALE, key);
  const terminal = k("ai.pinned.pin.terminal");
  const unix = k("ai.pinned.pin.unix");
  const windows = k("ai.pinned.pin.windows");
  return (
    <section
      aria-labelledby="pinned-pin"
      className={`${AI_CARD} tw-mt-3 tw-flex tw-flex-col tw-gap-4 tw-p-4 sm:tw-p-5`}
    >
      <div className="tw-flex tw-flex-col tw-gap-1">
        <h2 id="pinned-pin" className={AI_H2}>
          {k("ai.pinned.pin.title")}
        </h2>
        <p className={`${AI_MUTED} tw-m-0`}>{k("ai.pinned.pin.lead")}</p>
        <p className={`${AI_MUTED} tw-m-0`}>{k("ai.pinned.pin.disk")}</p>
        <p className={`${AI_MUTED} tw-m-0`}>
          {t(LOCALE, "ai.pinned.pin.cost", { size: formatTotal(bytes) })}
        </p>
      </div>
      <ol className="tw-m-0 tw-flex tw-list-decimal tw-flex-col tw-gap-4 tw-pl-5">
        <Step text={k("ai.pinned.pin.install")}>
          <a
            href={KUBO_INSTALL}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            {k("ai.pinned.pin.installLink")}
          </a>
        </Step>
        <Step
          text={k("ai.pinned.pin.path")}
          what={k("ai.pinned.pin.pathWhat")}
          commands={[
            { label: unix, code: 'export IPFS_PATH="$HOME/ipfs-models"' },
            {
              label: windows,
              code: String.raw`$env:IPFS_PATH = "$HOME\ipfs-models"`,
            },
          ]}
        />
        <Step
          text={k("ai.pinned.pin.init")}
          what={k("ai.pinned.pin.initWhat")}
          commands={[{ label: terminal, code: "ipfs init --profile server" }]}
        />
        <Step
          text={k("ai.pinned.pin.daemon")}
          what={k("ai.pinned.pin.daemonWhat")}
          commands={[{ label: terminal, code: "ipfs daemon" }]}
        />
        <Step
          text={t(LOCALE, "ai.pinned.pin.list", {
            count: formatNumber(LOCALE, cids.length),
            entries: formatNumber(LOCALE, entries),
            size: formatTotal(bytes),
          })}
          what={k("ai.pinned.pin.listWhat")}
          commands={[
            // Typed, not copied: copying the line would put it on the
            // clipboard in place of the CIDs it writes to the file.
            {
              label: k("ai.pinned.pin.mac"),
              code: "pbpaste > cids.txt",
              copy: false,
            },
            { label: windows, code: "Get-Clipboard > cids.txt", copy: false },
          ]}
        >
          <div>
            <AiCopyButton
              value={`${cids.join("\n")}\n`}
              text={t(LOCALE, "ai.pinned.pin.copy", {
                count: formatNumber(LOCALE, cids.length),
              })}
              copiedText={k("ai.pinned.copied")}
              label={k("ai.pinned.pin.copyLabel")}
              failedText={k("ai.pinned.copyFailed")}
            />
          </div>
        </Step>
        <Step
          text={k("ai.pinned.pin.run")}
          what={k("ai.pinned.pin.commandWhat")}
          commands={[
            { label: unix, code: "xargs -n1 ipfs pin add < cids.txt" },
            {
              label: windows,
              code: "Get-Content cids.txt | ForEach-Object { if ($_) { ipfs pin add $_ } }",
            },
          ]}
        />
      </ol>
      <p className={`${AI_MUTED} tw-m-0`}>{k("ai.pinned.pin.one")}</p>
      <p className={`${AI_MUTED} tw-m-0`}>
        {t(LOCALE, "ai.pinned.pin.hfConverted", {
          count: formatNumber(LOCALE, converted),
        })}
      </p>
      <p className={`${AI_MUTED} tw-m-0`}>{k("ai.pinned.pin.conditional")}</p>
    </section>
  );
}
