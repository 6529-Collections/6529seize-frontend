import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";

/** Which write a record is, for the words that name it. */
export type InBlockWrite =
  | "vote"
  | "ballot"
  | "rating"
  | "entry"
  | "withdrawal"
  | "edit"
  | "decision"
  | "pause"
  | "decisionChange"
  | "settings"
  | "disqualify"
  | "wave"
  | "settle"
  | "group"
  | "poll";

const WRITE_KEY = {
  vote: "chainIdentity.waves.inBlock.write.vote",
  ballot: "chainIdentity.waves.inBlock.write.ballot",
  rating: "chainIdentity.waves.inBlock.write.rating",
  entry: "chainIdentity.waves.inBlock.write.entry",
  withdrawal: "chainIdentity.waves.inBlock.write.withdrawal",
  edit: "chainIdentity.waves.inBlock.write.edit",
  decision: "chainIdentity.waves.inBlock.write.decision",
  pause: "chainIdentity.waves.inBlock.write.pause",
  decisionChange: "chainIdentity.waves.inBlock.write.decisionChange",
  settings: "chainIdentity.waves.inBlock.write.settings",
  disqualify: "chainIdentity.waves.inBlock.write.disqualify",
  wave: "chainIdentity.waves.inBlock.write.wave",
  settle: "chainIdentity.waves.inBlock.write.settle",
  group: "chainIdentity.waves.inBlock.write.group",
  poll: "chainIdentity.waves.inBlock.write.poll",
} as const;

/**
 * A waves write after a block took it: shown done at once, with a note
 * until its block is final, as wallets show a transaction. The words are
 * the 6529 Network's own, the same in its validator app; none says final
 * before the chain does.
 */
export function inBlockWords(locale: SupportedLocale) {
  return {
    done: t(locale, "chainIdentity.waves.inBlock.done"),
    finalSoon: t(locale, "chainIdentity.waves.inBlock.finalSoon"),
    /** The note alone under a title, as a sentence. */
    note: t(locale, "chainIdentity.waves.inBlock.note"),
    /** An entry's note: it shows in the lists once final. */
    entryNote: t(locale, "chainIdentity.waves.inBlock.entryNote"),
    /** The line under a composer or form holding an entry. */
    stageDone: t(locale, "chainIdentity.waves.inBlock.stageDone"),
    stageWaiting: t(locale, "chainIdentity.waves.inBlock.stageWaiting"),
    /** On hover and focus of a done line or vote: where it stands. */
    detailInBlock: t(locale, "chainIdentity.waves.inBlock.detailInBlock"),
    detailFinal: t(locale, "chainIdentity.waves.inBlock.detailFinal"),
    waiting: t(locale, "chainIdentity.waves.inBlock.waiting"),
    notKeptUntil: (time: string) =>
      t(locale, "chainIdentity.waves.inBlock.notKeptUntil", { time }),
    /** Once the clock is past its expiry, before the chain's time is. */
    notKept: t(locale, "chainIdentity.waves.inBlock.notKept"),
    notKeptLapsed: t(locale, "chainIdentity.waves.inBlock.notKeptLapsed"),
    /** A second entry while the last waits for its block to be final. */
    held: t(locale, "chainIdentity.waves.inBlock.held"),
    failed: t(locale, "chainIdentity.waves.inBlock.failed"),
    /** "Your vote", "Your entry", or "Your change" for one it can't name. */
    write: (write: InBlockWrite | null) =>
      t(
        locale,
        write === null
          ? "chainIdentity.waves.inBlock.write.change"
          : WRITE_KEY[write]
      ),
    /** "Your vote: Waiting for a block". */
    titled: (name: string, label: string) =>
      t(locale, "chainIdentity.waves.inBlock.titled", {
        write: name,
        label,
      }),
  };
}
