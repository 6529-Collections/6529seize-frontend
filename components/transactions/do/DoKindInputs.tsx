"use client";

import { useRef, type ChangeEvent } from "react";

import { CHAIN_HINT_CLASS } from "@/components/chain-identity/chainIdentityUi";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoPickItem } from "@/lib/chain-transactions/do/entry";
import type { Typed } from "@/lib/chain-transactions/do/fieldValues";
import { fileItems } from "@/lib/chain-transactions/do/fileItems";
import {
  isFileTyped,
  type FileHow,
  type FileTyped,
  type FlagsHow,
} from "@/lib/chain-transactions/do/kinds";
import { flagsProblems } from "@/lib/chain-transactions/do/pickRules";

import { DoPickInput, type KindInputProps } from "./DoInputs";
import { choiceText } from "./doWords";
import { devFileProblems } from "./useDoPicks";

/**
 * The inputs of two kinds of field: flags, a tick for each bit, and a
 * file, read in the page and offered as a pick's items are.
 */

/** The keys a pick gives: one, or several in the order picked. */
const keysOf = (typed: Typed): string[] => {
  if (Array.isArray(typed)) {
    return typed.filter((key): key is string => typeof key === "string");
  }
  return typeof typed === "string" ? [typed] : [];
};

/**
 * What a file field holds for what was read from the file named `name`:
 * its items, with none picked yet; or why there are none, in the words for
 * the person's file, or as the entry's own mistake.
 */
function fileTyped(
  name: string,
  read: Awaited<ReturnType<typeof fileItems>>
): FileTyped {
  if ("items" in read) {
    return { name, picked: [], items: read.items };
  }
  if ("refused" in read) {
    return { name, picked: [], problem: read.refused };
  }
  return {
    name,
    picked: [],
    problem: { words: "transactions.doScreen.cantFill" },
  };
}

/**
 * Ticks, one for each of the field's bits, in its words. Bits that aren't
 * each one bit once are the entry's mistake: no ticks show, and the field
 * says it can't be filled in (kinds.ts flagsOf). A tick the form started
 * from that isn't one of the bits stays, so the field goes on refusing it.
 */
export function DoFlagsInput({
  locale,
  id,
  busy,
  describedBy,
  typed,
  onChange,
  how,
  row,
  path,
}: KindInputProps & {
  readonly how: FlagsHow;
  readonly row: string;
  readonly path: string;
}) {
  const ticked: readonly Typed[] = Array.isArray(typed) ? typed : [];
  return (
    <div
      id={id}
      role="group"
      aria-describedby={describedBy}
      className="tw-flex tw-flex-col tw-gap-2"
    >
      {flagsProblems(how.bits).length === 0 &&
        how.bits.map((bit) => {
          const tick = String(bit.value);
          return (
            <label
              key={tick}
              className="tw-flex tw-cursor-pointer tw-items-center tw-gap-3 tw-text-sm tw-text-iron-100"
            >
              <input
                type="checkbox"
                className="tw-h-4 tw-w-4"
                checked={ticked.includes(tick)}
                disabled={busy}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...ticked, tick]
                      : ticked.filter((other) => other !== tick)
                  )
                }
              />
              {choiceText(locale, row, path, bit)}
            </label>
          );
        })}
    </div>
  );
}

/**
 * A file the person chooses, read in the page and never uploaded
 * (fileItems.ts), and its items to pick as a pick's are, which may fill in
 * other fields too (`onPick`). Only the file chosen last is kept, however
 * the reads finish. A file that can't be read gives no items, and its
 * words show under the field (kinds.ts fileOf). Items the entry's own
 * `read` got wrong are its mistake: the field refuses, and the console
 * names the entry (`slug`), the field (`path`) and each mistake. An item
 * may carry what it found only where the field is at the body's top
 * (`top`).
 */
export function DoFileInput({
  locale,
  id,
  busy,
  describedBy,
  typed,
  onChange,
  how,
  onPick,
  slug,
  path,
  top,
}: KindInputProps & {
  readonly how: FileHow;
  readonly onPick?: (item: DoPickItem) => void;
  readonly slug: string;
  readonly path: string;
  /** Whether the field is at the body's top, with no struct or row above it. */
  readonly top: boolean;
}) {
  const file = isFileTyped(typed) ? typed : null;
  const latest = useRef(0);
  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    if (chosen === undefined) {
      return;
    }
    latest.current += 1;
    const turn = latest.current;
    void fileItems({ ...how, top }, chosen).then((read) => {
      if (turn !== latest.current) {
        return;
      }
      if ("problems" in read) {
        devFileProblems(slug, path, read.problems);
      }
      onChange(fileTyped(chosen.name, read));
    });
  };
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <input
        id={id}
        type="file"
        className="tw-text-sm tw-text-iron-200"
        disabled={busy}
        aria-describedby={`${id}-local ${describedBy}`}
        onClick={(event) => {
          // Browsers send no change for the same file chosen again, as it
          // would be after the person fixes it; cleared, it is read again.
          const input = event.currentTarget;
          input.value = "";
        }}
        onChange={onFile}
      />
      <p id={`${id}-local`} className={CHAIN_HINT_CLASS}>
        {t(locale, "transactions.doScreen.file.local")}
      </p>
      {file !== null && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-200">
          {t(locale, "transactions.doScreen.document.file", {
            name: file.name,
          })}
        </p>
      )}
      {file !== null && "items" in file && (
        <DoPickInput
          locale={locale}
          id={`${id}-items`}
          busy={busy}
          describedBy={describedBy}
          items={file.items}
          {...(how.many === undefined ? {} : { many: how.many })}
          typed={file.picked}
          onChange={(next) => onChange({ ...file, picked: keysOf(next) })}
          onPick={onPick ?? (() => undefined)}
        />
      )}
    </div>
  );
}
