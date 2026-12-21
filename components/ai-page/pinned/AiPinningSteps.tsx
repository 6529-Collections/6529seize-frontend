"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatTotal } from "./pinnedCopy";
import type { ReactNode } from "react";

import { formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { LINK } from "@/components/validator-page/validatorStyles";
import AiCodeBlock from "../AiCodeBlock";
import AiCopyButton from "../AiCopyButton";
import { AI_CARD, AI_H2, AI_MUTED } from "../AiPageFrame";

const KUBO_INSTALL = "https://docs.ipfs.tech/install/command-line/";

type Command = {
  readonly label: string;
  readonly code: string;
  /** False for a command to type: copying it would replace the clipboard. */
  readonly copy?: boolean;
};

/** One numbered step: its words, then a block for each command. */
function Step({
  locale,
  text,
  what,
  commands = [],
  children,
}: {
  readonly locale: MessageLocale;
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
            locale={locale}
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
export default function AiPinningSteps({
  cids,
  entries,
  bytes,
  converted,
}: {
  readonly cids: readonly string[];
  readonly entries: number;
  readonly bytes: number;
  readonly converted: number;
}) {
  const locale = useBrowserLocale();
  const k = (key: MessageKey) => t(locale, key);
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
          {t(locale, "ai.pinned.pin.cost", {
            size: formatTotal(locale, bytes),
          })}
        </p>
      </div>
      <ol className="tw-m-0 tw-flex tw-list-decimal tw-flex-col tw-gap-4 tw-pl-5">
        <Step locale={locale} text={k("ai.pinned.pin.install")}>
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
          locale={locale}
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
          locale={locale}
          text={k("ai.pinned.pin.init")}
          what={k("ai.pinned.pin.initWhat")}
          commands={[{ label: terminal, code: "ipfs init --profile server" }]}
        />
        <Step
          locale={locale}
          text={k("ai.pinned.pin.daemon")}
          what={k("ai.pinned.pin.daemonWhat")}
          commands={[{ label: terminal, code: "ipfs daemon" }]}
        />
        <Step
          locale={locale}
          text={t(locale, "ai.pinned.pin.list", {
            count: formatNumber(locale, cids.length),
            entries: formatNumber(locale, entries),
            size: formatTotal(locale, bytes),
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
              text={t(locale, "ai.pinned.pin.copy", {
                count: formatNumber(locale, cids.length),
              })}
              copiedText={k("ai.pinned.copied")}
              label={k("ai.pinned.pin.copyLabel")}
              failedText={k("ai.pinned.copyFailed")}
            />
          </div>
        </Step>
        <Step
          locale={locale}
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
        {t(locale, "ai.pinned.pin.hfConverted", {
          count: formatNumber(locale, converted),
        })}
      </p>
      <p className={`${AI_MUTED} tw-m-0`}>{k("ai.pinned.pin.conditional")}</p>
    </section>
  );
}
