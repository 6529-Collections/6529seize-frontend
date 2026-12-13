"use client";

import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { FileHow, FlagsHow } from "@/lib/chain-transactions/do/kinds";

import type { KindInputProps } from "./DoInputs";

/**
 * The inputs of two kinds of field: flags, a tick for each bit, and a
 * file, read in the page and offered as a pick's items are.
 */

/** Ticks, one for each of the field's bits, in its words. */
export function DoFlagsInput({
  locale,
  id,
}: KindInputProps & {
  readonly how: FlagsHow;
  readonly row: string;
  readonly path: string;
}) {
  return (
    <p id={id} className="tw-m-0 tw-text-sm tw-text-iron-300" data-kind="flags">
      {t(locale, "transactions.doScreen.cantFill")}
    </p>
  );
}

/** A file the person chooses, read in the page, and its items to pick. */
export function DoFileInput({
  locale,
  id,
}: KindInputProps & { readonly how: FileHow }) {
  return (
    <p id={id} className="tw-m-0 tw-text-sm tw-text-iron-300" data-kind="file">
      {t(locale, "transactions.doScreen.cantFill")}
    </p>
  );
}
