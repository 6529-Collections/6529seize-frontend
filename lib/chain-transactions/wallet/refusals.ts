import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { refusalKey } from "@/lib/chain-transactions/records";

/**
 * The record's words for a refusal of `op`, by the chain's name for it.
 * Where the record has none, the page's own plain refusal: a refusal a
 * screen finds is always said, and never read as nothing to refuse.
 */
export const refusalWords = (op: string, name: string): MessageKey =>
  refusalKey(op, { name }) ?? "transactions.do.refused";
