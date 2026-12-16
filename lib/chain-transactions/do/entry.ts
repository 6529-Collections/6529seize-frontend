import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import type { ChainTypedData } from "@/lib/chain-identity/gateway";

import type { SignedOpName } from "../signedOps";

/**
 * One kind of change a /transactions/do screen makes: the operation it
 * signs and how the person fills in its body. The screen itself, the check
 * before signing and the record afterwards are the same for every entry.
 *
 * Its row and its address. An entry names its row on the Transactions page
 * by the row's id (`row`: rows.ts's camelCase id, "escrowHold") and declares
 * its own address (`slug`: /transactions/do/hold-payment). The row with
 * that id opens that address, and entries.test.ts holds every entry to
 * both, so the id and the slug map one to one: the id for the page's own
 * names and help, the slug for the address a person sees.
 *
 * Words: the screen's title is its row's name (rows.ts). A field's label is
 * its record label (`transactions.records.{OP}.fields.{name}` or the shared
 * field label), so the screen and the record name a field alike. Help text
 * is under the row's id, `transactions.do.{row}.*` in
 * transactions.en-US.json, each row's block in row order: `lede`,
 * `fields.{name}.help` for a field that needs a line, and
 * `fields.{name}.choices.{value}` for a choice's or a flag's words (its
 * `DoChoice.words`).
 */
export interface DoEntry<R = unknown> {
  /**
   * The operation it signs (signedOps.ts). For an operation whose body has
   * more than one form (`forms`), the form the screen starts on.
   */
  readonly op: SignedOpName;
  /** Its row's id in rows.ts: camelCase, as the row's words are keyed. */
  readonly row: string;
  /**
   * Its address, /transactions/do/{slug}: plain lowercase words joined by
   * "-", the verb first ("hold-payment", "end-sponsorship"), never an
   * operation's name or a word of the chain's own spec.
   */
  readonly slug: string;
  /**
   * Whom it acts for: the person's identity, or the wallet itself. Where
   * the body decides it (an escrow held for a wallet or for an identity,
   * by the payment picked), a function gives it.
   */
  readonly actor:
    | DoActor
    | ((body: DoBody, reads: R, ctx: DoContext, found: DoFound) => DoActor);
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
  /**
   * For an operation whose body has more than one form (families/types.ts
   * `FamilyOp`: a case, as SERVING_GRANT's, or the action it carries, as
   * PROPOSAL_CREATE 2's), one entry for all of them: the person's first
   * choice is the form, each in its own words, and the form chosen signs.
   * `op` is one of them.
   */
  readonly forms?: readonly DoForm<R>[];
  /**
   * Where the chain decides the form and the person doesn't (an answer to
   * a proposal signs the form of the proposal picked): the form, by its
   * `op`, once the body (`DoBody`: no fixed field is in it) and what was
   * found say it; null until then. The screen shows no choice of form for
   * it.
   */
  readonly formOf?: (
    body: DoBody,
    reads: R,
    found: DoFound
  ) => SignedOpName | null;
  /**
   * The values a link to the screen may carry, by name, each with its own
   * check (/transactions/do/offer-version?work=0x… from the identity
   * page's work view). Only these reach `ctx.params`, and any other name is
   * dropped. A value its check refuses stops the screen before its reads,
   * and nothing is read with it (linkParams.ts).
   */
  readonly query?: Readonly<Record<string, (value: string) => boolean>>;
  /**
   * The chain state the screen reads before the form shows. Plain data
   * (JSON values and bigints): the check is keyed on it, and a change
   * inside a Map or Set would not run it again.
   */
  readonly reads?: (ctx: DoContext) => Promise<R>;
  /** The values the form starts with, by body field. */
  readonly prefill?: (reads: R, ctx: DoContext) => DoBody;
  /**
   * The values a link's params give the form, by body field, over
   * `prefill`'s. The screen reads each as it reads what is typed, through
   * the same checks, so a link can't fill in what a person couldn't.
   */
  readonly preset?: (params: DoParams) => DoBody;
  /**
   * Lines the screen shows beside the form, from what is filled in so far
   * ("Making a collection costs {fee} $fake6529", with the fee from
   * GET /v1/ops); none when it gives none.
   */
  readonly notes?: (
    body: DoBody,
    reads: R,
    ctx: DoContext,
    found: DoFound
  ) => readonly DoSay[];
  /**
   * A refusal the page can see before any draft is asked for, in the
   * words the record gives the chain's own refusal; null when there is
   * none. It runs on every change, before `check`.
   */
  readonly guard?: (
    body: DoBody,
    reads: R,
    ctx: DoContext,
    found: DoFound
  ) => DoSay | null;
  /**
   * A refusal only a read can find (whether a work still takes offers):
   * run when the form is filled in and the guard says nothing, after the
   * reads, the link's params and each pick's own read, and before the
   * draft is asked for; null when it finds nothing, else its refusal in
   * words. Nothing is signed until it gives null: a read that fails means
   * the change couldn't be checked, and the screen says so and doesn't
   * sign. A change to the body, to what the picks found or to what the
   * screen read stops it (`ctx.signal`) and runs it again, so no answer
   * about an older one shows (useDoCheck.ts).
   */
  readonly check?: (
    body: DoBody,
    reads: R,
    ctx: DoContext,
    found: DoFound
  ) => Promise<DoSay | null>;
  /**
   * A last look at the draft itself, after the page has checked the chain's
   * draft against the body (checkedDraft.ts) and before the wallet is asked
   * to sign: the typed data the wallet shows, with the body, the reads,
   * the context with the fee limit and clock the draft was checked against
   * (DoSignContext), and what was found. Null to sign; else its refusal in
   * words, and nothing is signed. It fails closed: a throw, or anything but
   * null or words, means the draft couldn't be checked, and nothing is
   * signed (signCheck.ts).
   */
  readonly beforeSign?: (
    typedData: ChainTypedData,
    body: DoBody,
    reads: R,
    ctx: DoSignContext,
    found: DoFound
  ) => DoSay | null;
  /** For a change that can't be undone: what the person confirms first. */
  readonly confirm?: DoConfirm<R>;
  /**
   * The wallet the change is signed as, when the connected wallet signs as
   * a member of that wallet's own rules: the draft names it as the signer
   * and the connected wallet as entry 0's key (draftAsk.ts
   * `DraftAsk.member`). Null, or left out, for the connected wallet itself.
   */
  readonly signsAs?: (body: DoBody, reads: R, ctx: DoContext) => Hex | null;
  /** The signatures after entry 0, role by role, where more than one key signs. */
  readonly signers?: readonly DoSigner<R>[];
}

/**
 * The body as the form holds it, by field name, with what the items
 * picked set (`DoPickItem.sets`) and without the fixed fields: the screen
 * sets those only when it asks for the change, from the finished body of
 * the form that signs. `formOf`, `guard`, `notes`, `check`, `actor`,
 * `signers` and a field's `when` and `otherwise` are given this body, so
 * none of them reads a fixed field. The request gives `actor` and
 * `signers` the body asked for too, so one that read a fixed field would
 * answer the screen and the request apart. `lane`, `signsAs`, `confirm`'s
 * text and `beforeSign` get the body asked for, with the fixed fields set.
 */
export type DoBody = Readonly<Record<string, unknown>>;

/**
 * A value as the body holds it, which its JSON carries as it is: an
 * integer of up to 32 bits as a number and a wider one as its decimal
 * string (leafValues.ts `intValue`), never a bigint, at any depth. Every
 * value an entry writes into the body is one: a pick item's value and
 * what it sets (`DoPickItem`), a hidden field's `otherwise`, and a fixed
 * field's value (`DoField` "fixed").
 */
export type DoJson =
  | string
  | number
  | boolean
  | null
  | readonly DoJson[]
  | { readonly [name: string]: DoJson };

/** Whom a change acts for: the person's identity, or the wallet itself. */
export type DoActor = "identity" | "wallet";

/** A link's values, by name: only those the entry's `query` declares. */
export type DoParams = Readonly<Record<string, string>>;

/**
 * What each pick's own `read` found, or the item picked's own `found`, by
 * the pick or file field's name, once its item is picked; a field with
 * neither, or none picked yet, isn't here.
 */
export type DoFound = Readonly<Record<string, unknown>>;

/**
 * The most decimal places an amount has: $fake6529's 18, the network
 * currency's, and the most the page writes any asset's amount to.
 */
export const MOST_PLACES = 18;

/** Whether `value` is a number of decimal places: whole, 0 to 18. */
export const isPlaces = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) <= MOST_PLACES;

/**
 * A value in words: text and numbers as they are, and an amount or a date
 * as the value itself, which the screen writes in one place, alike on
 * every screen. An amount is written exactly, every place it has, and a
 * date in UTC. An entry never formats either, and the context gives it no
 * locale to try.
 */
export type DoSayValue =
  | string
  | number
  | {
      /** An amount of $fake6529, the network's currency. */
      readonly kind: "amount";
      /** In base units. */
      readonly units: bigint;
      readonly asset?: undefined;
      /** $fake6529's 18 places, whether given or left out. */
      readonly decimals?: typeof MOST_PLACES;
    }
  | {
      /** An amount of any other asset, which always gives its places. */
      readonly kind: "amount";
      /** In base units. */
      readonly units: bigint;
      /** The asset, by its ID. */
      readonly asset: Hex;
      /** Its decimal places, 0 to 18 (`isPlaces`). */
      readonly decimals: number;
    }
  | {
      /** A day, or a day and its time of day ("time"), in UTC. */
      readonly kind: "date" | "time";
      /** Milliseconds since 1970-01-01T00:00:00Z. */
      readonly ms: number;
    };

/** Words from the message file, with their values. */
export interface DoSay {
  readonly words: MessageKey;
  readonly values?: Readonly<Record<string, DoSayValue>>;
}

/**
 * Whether `value` is a value in words as `DoSayValue` has it: text, a
 * finite number, a date's milliseconds, or an amount in base units whose
 * places are known. An amount of $fake6529 gives 18 places or none; an
 * amount of any other asset names it and gives its own (`isPlaces`), so
 * none is written to places it doesn't have.
 */
function isSayValue(value: unknown): boolean {
  if (typeof value === "string") {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { kind, units, asset, decimals, ms } = value as Readonly<
    Record<string, unknown>
  >;
  if (kind === "date" || kind === "time") {
    return typeof ms === "number" && Number.isFinite(ms);
  }
  if (kind !== "amount" || typeof units !== "bigint") {
    return false;
  }
  return asset === undefined
    ? decimals === undefined || decimals === MOST_PLACES
    : typeof asset === "string" && isPlaces(decimals);
}

/**
 * Whether `value` is words as an entry gives them: an object whose `words`
 * is text, with values, if any, each a value in words (`isSayValue`). The
 * screen holds what an entry's check and its look before signing give
 * back to this, and takes anything else as no answer, so nothing is
 * signed on it (reviewCheck.ts, signCheck.ts).
 */
export function isSay(value: unknown): value is DoSay {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { words, values } = value as Readonly<Record<string, unknown>>;
  if (typeof words !== "string") {
    return false;
  }
  return (
    values === undefined ||
    (typeof values === "object" &&
      values !== null &&
      Object.values(values).every(isSayValue))
  );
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
  /** The link's values the entry declares, each checked; else empty. */
  readonly params: DoParams;
  readonly signal: AbortSignal;
}

/**
 * The context at Sign (`DoEntry.beforeSign`): the screen's, with the
 * figures the page checked the draft against (checkedDraft.ts).
 */
export interface DoSignContext extends DoContext {
  /** The fee limit the page showed before Sign, in base units. */
  readonly mostFee: bigint | null;
  /** This computer's clock, ms. */
  readonly now: number;
}

/**
 * One choice of a `choice` field, or one flag of a `flags` field: its
 * value in the body, and its words.
 */
export interface DoChoice {
  readonly value: number;
  readonly words: MessageKey;
}

/**
 * One item a `pick` or a `file` field offers: its value in the body, its
 * words, and any other body fields choosing it fills in. The screen
 * refuses a name in `sets` that the operation's body doesn't have, or that
 * its field's `fills` doesn't name (pickRules.ts `pickItemsProblems`).
 */
export interface DoPickItem {
  /**
   * What tells it from the field's other items, unique among them. Never
   * its place in the list, which moves when a read refreshes while the
   * person is choosing; never its value alone, which two items may share
   * (two editions of one work, apart only in what they set). The screen
   * keeps the key picked through the pick, what it sets and the body
   * signed.
   */
  readonly key: string;
  readonly value: DoJson;
  readonly say: DoSay;
  /** More lines under its words: its amount, its dates, its state. */
  readonly lines?: readonly DoSay[];
  /** Why it can't be picked now, when it can't: it shows, and says this. */
  readonly unavailable?: DoSay;
  /** The other body fields this choice sets, by name. */
  readonly sets?: Readonly<Record<string, DoJson>>;
  /**
   * What the item already holds that the screen would otherwise read once
   * it is picked (a file's wallet, its network and who signs for it): it
   * goes to `found` under the field's name, as a pick's own `read` result
   * does. Only for an item of a pick or file field that picks one at the
   * body's top; never on a pick field with its own `read` (a file field's
   * `read`, which turns its text into items, doesn't count). The screen
   * refuses it anywhere else (pickRules.ts `pickItemsProblems`).
   */
  readonly found?: unknown;
}

/**
 * How many of a pick's items the person picks: one when left out; "any",
 * several, which the body lists in the order the items come; "ordered",
 * several, which the body lists in the order the person puts them, for a
 * list whose places matter (a wallet's members, whom its rules and
 * recovery starters name by place). An item of a pick of several sets no
 * other field.
 */
export type DoMany = "any" | "ordered";

/**
 * The other body fields a pick's or a file's items set (`DoPickItem.sets`),
 * by name, at the field's own level of the body. The form never shows
 * them: they come from the item picked. None is a field the entry fills
 * itself, and a pick of several fills none.
 */
type DoFills = readonly string[];

/**
 * How one body field is filled in:
 * - identity: an identity, by handle or picked; the body gets its id;
 * - wallet: one address; in a 32-byte field, its address word (below);
 * - account: an identity or a wallet, as the person chooses, with the
 *   code of its kind written beside it where the body has a field for
 *   that (`kinds`);
 * - amount: a decimal amount of the network's currency, $fake6529, to
 *   its 18 places; or of the asset `asset` names, or of what the body
 *   makes, to the places `decimals` gives (`DoPlaces`), which an amount
 *   naming an asset must give; an asset that turns out to be $fake6529
 *   keeps its 18; the body gets base units;
 * - number: a whole number, within `min` and `max` and the codec's size;
 * - day: a date, as a TDH day; timeS and timeMs: a date and time;
 * - choice: one of `choices`; yesNo: a tick, as 1 or 0;
 * - flags: ticks, one bit each; the body gets the bitwise OR of the bits
 *   ticked;
 * - text and handle: text, within the codec's length; text into a bytes
 *   field is what the field's own `bytes` gives (a binary multiaddr);
 * - word: a 32-byte value typed or pasted, 0x and 64 hex digits in any
 *   case, spaces around it dropped; the body gets it in lower case
 *   (typedWord.ts);
 * - document: a file or pasted text; the body gets its IPFS CID, or empty
 *   bytes for none where the field may be left `empty`;
 * - ops: kinds of transaction;
 * - struct: a struct the body nests, each of its fields filled as `fields`
 *   says;
 * - list: rows of `item`, at most `maxItems` and the codec's limit; an
 *   item may be a struct. Where the codec's type is a set (FEE_SPONSOR_SET's
 *   beneficiaries), the screen sorts the rows as the set takes them, by
 *   their encoded bytes (codec/ce.ts `sortSetEntries`), and refuses a row
 *   given twice;
 * - pick: one or several of the items the entry's reads give; one may
 *   fill in other fields too, which the form never shows (`fills`);
 * - file: one or several of the items read from a file the person chooses,
 *   offered as a pick's are;
 * - fixed: set by the screen, never typed, from what the person filled in
 *   and picked, just before the draft is asked for.
 *
 * Any field may be typed only when the body (`DoBody`: no fixed field is
 * in it) says so (`when`), and set from the body otherwise (`otherwise`):
 * a fixed-supply token's initial supply is its cap, so no one types the
 * cap twice.
 *
 * Into the body's bytes, as the 6529 validator's own vectors write them
 * (fieldBytes.test.ts holds both rules to them):
 * - a wallet into a 32-byte field is its address word: twelve zero bytes,
 *   then the address's twenty (chain-identity/state.ts `addressWord`), as
 *   CHAIN-SPEC 1.3 asks of a transfer's `bytes32 recipient` and 1.6 of
 *   holder kind 2, ADDRESS;
 * - text is the UTF-8 of the text as typed, with no normalising, since the
 *   chain stores free text exactly as signed (P28 §2.5). A string field
 *   takes it so. A bytes field takes text only through its own `bytes`,
 *   and entries.test.ts refuses one without.
 */
export type DoField<R = unknown> = DoFieldHow<R> & DoWhen;

/**
 * An amount field's decimal places (`DoField` "amount" `decimals`): read
 * from a field beside it, a whole number (`field`), or a constant
 * (`places`, 0 for an asset counted in whole units), 0 to 18 either way
 * (`isPlaces`). An object, never a bare name or number, so a reader can't
 * take one for the other.
 * @api
 */
export type DoPlaces = { readonly field: string } | { readonly places: number };

/** A field typed only when `when` says, else set by `otherwise`. */
type DoWhen =
  | { readonly when?: undefined; readonly otherwise?: undefined }
  | {
      readonly when: (body: DoBody) => boolean;
      readonly otherwise: (body: DoBody) => DoJson;
    };

type DoFieldHow<R> =
  | {
      readonly kind:
        | "identity"
        | "wallet"
        | "day"
        | "timeS"
        | "timeMs"
        | "yesNo"
        | "handle"
        | "ops"
        | "word";
    }
  | {
      readonly kind: "text";
      /**
       * For a bytes field: the bytes the text encodes to (a binary
       * multiaddr), or null where the text isn't one, which the field
       * refuses as it refuses any text it can't take. A bytes field needs
       * one. Left out, a string field gets the text.
       */
      readonly bytes?: (text: string) => Hex | null;
    }
  | {
      readonly kind: "account";
      /**
       * For a body that writes the account's kind in a field of its own
       * beside it: that field, a u8 at the same level of the body and
       * filled by nothing else, and the code each kind writes there, set
       * per field since operations number kinds apart (an escrow's
       * controller 1 for an identity and 2 for a wallet; a wallet's
       * members 1 for a wallet; a work's shares 2 for an address). Only a
       * kind given a code may be typed. Left out, the field takes either,
       * and writes no kind.
       */
      readonly kinds?: {
        readonly field: string;
        readonly identity?: number;
        readonly wallet?: number;
      };
    }
  | ({
      readonly kind: "amount";
      readonly min?: bigint;
      readonly max?: bigint;
    } & (
      | {
          /** No asset: $fake6529, the network's currency. */
          readonly asset?: undefined;
          /**
           * Left out for $fake6529's 18 places; given for an amount of
           * what the body makes (a token's cap, in the token's own
           * `decimals`).
           */
          readonly decimals?: DoPlaces;
        }
      | {
          /** The body field beside it that names the asset. */
          readonly asset: string;
          /**
           * The places of any asset it names but $fake6529, which keeps
           * its 18 whatever this says; required, so no asset's amount is
           * read at places it doesn't have.
           */
          readonly decimals: DoPlaces;
        }
    ))
  | { readonly kind: "number"; readonly min?: bigint; readonly max?: bigint }
  | { readonly kind: "choice"; readonly choices: readonly DoChoice[] }
  | {
      readonly kind: "flags";
      /** One bit each, a single power of two, no two the same. */
      readonly bits: readonly DoChoice[];
    }
  | {
      readonly kind: "document";
      /** It may be left empty: the chain takes empty bytes as no document. */
      readonly empty?: true;
    }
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
      readonly many?: DoMany;
      readonly fills?: DoFills;
      /**
       * Lines about the list as a whole: why there is nothing to pick, or
       * that some aren't shown.
       */
      readonly notes?: (reads: R, ctx: DoContext) => readonly DoSay[];
      /**
       * A read of the item picked (a held payment's own record), run once
       * it is picked and again when it changes; what it finds goes to
       * `guard`, `check`, `notes`, `actor` and `formOf` as `found`, under
       * this field's name. Only on a field of the body's top level that
       * picks one.
       */
      readonly read?: (value: unknown, ctx: DoContext) => Promise<unknown>;
    }
  | {
      readonly kind: "file";
      /**
       * The file's text as items, each with its own key; null when the
       * text isn't what it takes. The page reads the file in the browser
       * and never uploads it (fileItems.ts: at most 1 MB, UTF-8).
       */
      readonly read: (text: string) => readonly DoPickItem[] | null;
      readonly many?: DoMany;
      readonly fills?: DoFills;
    }
  | {
      readonly kind: "fixed";
      readonly value: (body: DoBody, reads: R, ctx: DoContext) => DoJson;
    };

/**
 * One form of an entry's operation (`DoEntry.forms`): its own entry in
 * SIGNED_OPS, which signs when it is chosen, its words in the choice of
 * form, and how its body is filled where that differs from the entry's.
 * Its `fields` are read over the entry's.
 */
export interface DoForm<R = unknown> {
  readonly op: SignedOpName;
  readonly say: DoSay;
  readonly fields?: Readonly<Record<string, DoField<R>>>;
  readonly prefill?: (reads: R, ctx: DoContext) => DoBody;
  readonly guard?: (
    body: DoBody,
    reads: R,
    ctx: DoContext,
    found: DoFound
  ) => DoSay | null;
  readonly lane?: number | ((body: DoBody, reads: R) => number);
}

/**
 * A step before signing a change that can't be undone: a tick, or the
 * person types `text` (a handle being given up, say) to go on. A `text`
 * that reads empty keeps Sign off.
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
 * (draftAsk.ts `DraftAsk.signers`).
 */
export interface DoSigner<R = unknown> {
  readonly role: number;
  readonly words: MessageKey;
  readonly wallets: (body: DoBody, reads: R) => readonly Hex[];
  /**
   * Where the person picks who signs in this role, of the wallets
   * `wallets` gives; left out, every one of them signs. Only for role 2:
   * roles 4 and 5 are fixed by their operation.
   *
   * Both are the chain's own (chain-api `api_mode/policy.rs`
   * `Sets::complete` and `Sets::helps`): `complete`, whether the wallets
   * picked make a set the chain takes, and `helps`, whether `wallet` can
   * still be added on the way to one. "At least k of them" is one case;
   * under "any 2 of A, B and C, or D alone" only some picks make a
   * smallest set, and a bigger one is refused. The screen offers a wallet
   * only while it helps, signs only a complete pick, and clears the picks
   * when the body changes; the picked wallets, sorted, are the role's.
   */
  readonly pick?: {
    readonly complete: (
      picked: readonly Hex[],
      body: DoBody,
      reads: R
    ) => boolean;
    readonly helps: (
      picked: readonly Hex[],
      wallet: Hex,
      body: DoBody,
      reads: R
    ) => boolean;
  };
}

/**
 * An entry for the registry (entries/index.ts), its reads' type kept
 * where it is written and dropped where the screens take any entry.
 */
export const doEntry = <R>(entry: DoEntry<R>): DoEntry =>
  entry as unknown as DoEntry;
