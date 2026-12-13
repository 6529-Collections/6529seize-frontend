import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";

import type { SignedOpName } from "../signedOps";

/**
 * One kind of change a /transactions/do screen makes: the operation it
 * signs and how the person fills in its body. The screen itself, the check
 * before signing and the record afterwards are the same for every entry.
 *
 * Words: the screen's title is its row's name (rows.ts). A field's label is
 * its record label (`transactions.records.{OP}.fields.{name}` or the shared
 * field label), so the screen and the record name a field alike. Help text
 * is under `transactions.do.{slug}.*` in transactions.en-US.json, each
 * slug's block in slug order: `lede`, and `fields.{name}.help` for a field
 * that needs a line.
 */
export interface DoEntry<R = unknown> {
  /** The operation it signs (signedOps.ts). */
  readonly op: SignedOpName;
  /**
   * Its address, /transactions/do/{slug}: lowercase words joined by "-".
   * A row of its operation in rows.ts opens it (`screen`).
   */
  readonly slug: string;
  /** Whom it acts for: the person's identity, or the wallet itself. */
  readonly actor: "identity" | "wallet";
  /**
   * The nonce lane it asks for, one of its operation's; 0 when left out.
   * Where the body decides it, a function gives it, and the draft check
   * refuses a lane the operation doesn't take.
   */
  readonly lane?: number | ((body: DoBody, reads: R) => number);
  /**
   * How a body field is filled in, where its record's display kind
   * (records/types.ts `FieldShow`) doesn't say it. Every body field is
   * filled one way: here, by its display kind, or left out as optional.
   */
  readonly fields?: Readonly<Record<string, DoField<R>>>;
  /** The chain state the screen reads before the form shows. */
  readonly reads?: (ctx: DoContext) => Promise<R>;
  /** The values the form starts with, by body field. */
  readonly prefill?: (reads: R, ctx: DoContext) => DoBody;
  /**
   * A refusal the page can see before any draft is asked for, in the
   * words the record gives the chain's own refusal; null when there is none.
   */
  readonly guard?: (body: DoBody, reads: R, ctx: DoContext) => DoSay | null;
  /** For a change that can't be undone: what the person confirms first. */
  readonly confirm?: DoConfirm<R>;
  /**
   * The wallet the change is signed as, when the connected wallet signs as
   * a member of that wallet's own rules: the draft names it as the signer
   * and the connected wallet as entry 0's key (checkedDraft.ts
   * `DraftAsk.member`). Null, or left out, for the connected wallet itself.
   */
  readonly signsAs?: (body: DoBody, reads: R, ctx: DoContext) => Hex | null;
  /** The signatures after entry 0, role by role, where more than one key signs. */
  readonly signers?: readonly DoSigner<R>[];
}

/** The body as the form holds it, by field name. */
export type DoBody = Readonly<Record<string, unknown>>;

/** Words from the message file, with their values. */
export interface DoSay {
  readonly words: MessageKey;
  readonly values?: Readonly<Record<string, string | number>>;
}

/** What every screen knows before it reads anything else. */
export interface DoContext {
  /** The connected wallet, lowercase; null before one is connected. */
  readonly wallet: Hex | null;
  /** The identity the wallet is in; null for a wallet in none. */
  readonly identity: {
    readonly id: Hex;
    readonly handle: string | null;
  } | null;
  readonly signal: AbortSignal;
}

/** One choice of a `choice` field: its value in the body, and its words. */
interface DoChoice {
  readonly value: number;
  readonly words: MessageKey;
}

/**
 * One item a `pick` field offers: its value in the body, its words, and
 * any other body fields choosing it fills in. The screen refuses a name in
 * `sets` that the operation's body doesn't have.
 */
interface DoPickItem {
  readonly value: unknown;
  readonly say: DoSay;
  /** The other body fields this choice sets, by name. */
  readonly sets?: DoBody;
}

/**
 * How one body field is filled in:
 * - identity: an identity, by handle or picked; the body gets its id;
 * - wallet: one address;
 * - account: an identity or a wallet, as the person chooses;
 * - amount: a decimal amount of the asset `asset` names, or of the
 *   network's currency; the body gets base units;
 * - number: a whole number, within `min` and `max` and the codec's size;
 * - day: a date, as a TDH day; timeS and timeMs: a date and time;
 * - choice: one of `choices`; yesNo: a tick, as 1 or 0;
 * - text and handle: text, within the codec's length;
 * - document: a file or pasted text; the body gets its IPFS CID;
 * - ops: kinds of transaction;
 * - struct: a struct the body nests, each of its fields filled as `fields`
 *   says;
 * - list: rows of `item`, at most `maxItems` and the codec's limit; an
 *   item may be a struct;
 * - pick: one of the items the entry's reads give, which may fill in other
 *   fields too;
 * - fixed: set by the screen, never typed, from what the person filled in
 *   and picked, just before the draft is asked for.
 */
export type DoField<R = unknown> =
  | {
      readonly kind:
        | "identity"
        | "wallet"
        | "account"
        | "day"
        | "timeS"
        | "timeMs"
        | "yesNo"
        | "text"
        | "handle"
        | "document"
        | "ops";
    }
  | {
      readonly kind: "amount";
      /** The body field naming the asset; the network's currency if none. */
      readonly asset?: string;
      readonly min?: bigint;
      readonly max?: bigint;
    }
  | { readonly kind: "number"; readonly min?: bigint; readonly max?: bigint }
  | { readonly kind: "choice"; readonly choices: readonly DoChoice[] }
  | {
      readonly kind: "struct";
      readonly fields: Readonly<Record<string, DoField<R>>>;
    }
  | {
      readonly kind: "list";
      readonly item: DoField<R>;
      readonly maxItems?: number;
    }
  | {
      readonly kind: "pick";
      readonly items: (reads: R, ctx: DoContext) => readonly DoPickItem[];
    }
  | {
      readonly kind: "fixed";
      readonly value: (body: DoBody, reads: R, ctx: DoContext) => unknown;
    };

/**
 * A step before signing a change that can't be undone: a tick, or the
 * person types `text` (a handle being given up, say) to go on.
 */
export type DoConfirm<R = unknown> =
  | { readonly kind: "tick"; readonly words: MessageKey }
  | {
      readonly kind: "type";
      readonly words: MessageKey;
      readonly text: (body: DoBody, reads: R) => string;
    };

/**
 * One role of the signatures after entry 0: the role as the chain numbers
 * it (2 a co-signer, 4 IDENTITY_JOIN's joining wallet, 5 a wallet of the
 * identity IDENTITY_MERGE merges), who signs in it, and in words. The
 * screen sorts each role's wallets ascending, leaves out entry 0's own,
 * and puts the roles one after another in the order given here
 * (checkedDraft.ts `DraftAsk.signers`).
 */
export interface DoSigner<R = unknown> {
  readonly role: number;
  readonly words: MessageKey;
  readonly wallets: (body: DoBody, reads: R) => readonly Hex[];
}

/**
 * An entry for the registry (entries/index.ts), its reads' type kept
 * where it is written and dropped where the screens take any entry.
 */
export const doEntry = <R>(entry: DoEntry<R>): DoEntry =>
  entry as unknown as DoEntry;
