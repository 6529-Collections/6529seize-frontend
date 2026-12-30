/**
 * @jest-environment node
 */
import type { CeType, Fields } from "@/lib/chain/codec/schema";
import { DO_ENTRIES } from "@/lib/chain-transactions/do/entries";
import { WITHDRAW_MODEL } from "@/lib/chain-transactions/do/entries/ai";
import {
  doEntry,
  isPlaces,
  type DoEntry,
  type DoField,
  type DoForm,
  type DoSayValue,
} from "@/lib/chain-transactions/do/entry";
import { flagsProblems } from "@/lib/chain-transactions/do/pickRules";
import { offeredGroups, type RowWhere } from "@/lib/chain-transactions/rows";
import {
  notOpenYet,
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";
import { CHAIN_OPS } from "@/tests/support/chainOps";

import {
  EXAMPLE_FAMILY,
  withExampleFamily,
  type WithExample,
} from "../../chain/codec/fixtures/exampleFamily";

/**
 * The /transactions/do screens' entries (lib/chain-transactions/do): each
 * signs an operation the page signs, from a row of its own that opens its
 * own address (a slug in plain words), asks for a lane its operation waits
 * in, names only fields its body has, down to a nested struct's, and
 * holds the kinds whose codec type matters to it: a struct, a list, an
 * account or a word into a 32-byte word, flags into a whole number, text
 * into bytes only by its own encoding, a document left empty only in
 * bytes, a pick of several only into a list, and an asset's amount only
 * with its places. It lets a pick fill only fields the form doesn't show,
 * names only signature roles its operation takes, and keeps its forms to
 * forms of one operation. What an entry's functions give (a pick's items,
 * a lane or a form the body decides) is checked when the screen runs
 * (pickRules.ts).
 */

/** A row as entryProblems reads it: its id, its operation, where it leads. */
interface RowLink {
  readonly id: string;
  readonly op: string;
  readonly where: RowWhere;
}

type Signed = WithExample["SIGNED_OPS"];

/**
 * The fields a made-up entry fills: always given, since an optional
 * property can't be passed undefined (exactOptionalPropertyTypes).
 */
type EntryFields = NonNullable<DoEntry["fields"]>;

/** Every row of the Transactions page, for every operation it could list. */
const PAGE_ROWS: readonly RowLink[] = offeredGroups(
  new Set([
    ...CHAIN_OPS.map((op) => op.name),
    ...Object.values(SIGNED_OPS).map((op) => op.codec.name),
  ]),
  true
).flatMap((group) => group.rows);

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DO = "/transactions/do/";

/**
 * Words of the chain's own spec that no address uses: a person knows an
 * identity, never a "profile", and none of the others.
 */
const SPEC_WORDS: ReadonlySet<string> = new Set([
  "attest",
  "cid",
  "escrow",
  "nonce",
  "principal",
  "profile",
  "roster",
  "seat",
  "xtdh",
]);

/**
 * The roles of the signatures after entry 0 an entry may name (chain-tx
 * header.rs), and the one operation each is for; null for any.
 */
const ROLES: Readonly<Record<number, SignedOpName | null>> = {
  2: null,
  4: "IDENTITY_JOIN",
  5: "IDENTITY_MERGE",
};

/**
 * What a field is checked beside: its entry (and form), the codec's
 * fields at its level of the body, and the fields the entry fills there.
 */
interface Level {
  readonly label: string;
  readonly types: ReadonlyMap<string, CeType>;
  readonly filled: Readonly<Record<string, DoField>>;
  readonly top: boolean;
}

const levelOf = (
  label: string,
  fields: Fields,
  filled: Readonly<Record<string, DoField>>,
  top = false
): Level => ({ label, types: new Map(fields), filled, top });

/**
 * Text: into a bytes field only through its own encoding (`bytes`), and
 * an encoding only into a bytes field, so the body never holds a string
 * where the chain reads bytes.
 */
function textProblems(at: string, encodes: boolean, type: CeType): string[] {
  const intoBytes = type.kind === "bytes" || type.kind === "bytesN";
  if (intoBytes && !encodes) {
    return [`${at} fills a bytes field, but doesn't encode its text to bytes`];
  }
  if (encodes && !intoBytes) {
    return [`${at} encodes its text to bytes, but isn't a bytes field`];
  }
  return [];
}

/**
 * An account: an identity's id or a wallet's address word, so a 32-byte
 * word either way, and its kind's field and codes where it writes one.
 */
function accountProblems(
  level: Level,
  at: string,
  kinds:
    | {
        readonly field: string;
        readonly identity?: number;
        readonly wallet?: number;
      }
    | undefined,
  word: CeType
): string[] {
  const problems: string[] = [];
  if (word.kind !== "bytesN" || word.size !== 32) {
    problems.push(`${at} isn't a 32-byte word`);
  }
  if (kinds === undefined) {
    return problems;
  }
  const type = level.types.get(kinds.field);
  if (type?.kind !== "uint" || type.bits !== 8) {
    problems.push(
      `${at} writes its kind in ${kinds.field}, not a u8 beside it`
    );
  }
  const pickFills = Object.values(level.filled).some(
    (field) =>
      (field.kind === "pick" || field.kind === "file") &&
      field.fills?.includes(kinds.field) === true
  );
  if (Object.hasOwn(level.filled, kinds.field) || pickFills) {
    problems.push(
      `${at} writes its kind in ${kinds.field}, which is filled too`
    );
  }
  const codes = [kinds.identity, kinds.wallet].flatMap((c) =>
    c === undefined ? [] : [c]
  );
  if (codes.length === 0) {
    problems.push(`${at} takes no kind`);
  }
  if (codes.some((c) => !Number.isInteger(c) || c < 1 || c > 255)) {
    problems.push(`${at} has a kind code outside 1 to 255`);
  }
  if (codes.length === 2 && codes[0] === codes[1]) {
    problems.push(`${at} gives both kinds one code`);
  }
  return problems;
}

/**
 * An amount: the asset it names is a field beside it, and an amount
 * naming one gives its places (`decimals`), never left to a default: from
 * another whole-number field beside it, never itself, or a constant from 0
 * to 18. Read at the wrong places, an amount is off by a power of ten.
 */
function amountProblems(
  level: Level,
  at: string,
  name: string,
  { asset, decimals }: { readonly asset?: unknown; readonly decimals?: unknown }
): string[] {
  const problems: string[] = [];
  if (asset !== undefined) {
    if (typeof asset !== "string" || !level.types.has(asset)) {
      problems.push(`${at} reads ${String(asset)}, which isn't beside it`);
    }
    if (decimals === undefined) {
      problems.push(`${at} reads an asset's amount, but not its places`);
    }
  }
  if (decimals === undefined) {
    return problems;
  }
  const { field, places } = (
    typeof decimals === "object" && decimals !== null ? decimals : {}
  ) as { readonly field?: unknown; readonly places?: unknown };
  if (typeof field === "string" && places === undefined) {
    const type = level.types.get(field);
    if (field === name) {
      problems.push(`${at} reads its places from itself`);
    } else if (type === undefined) {
      problems.push(`${at} reads ${field}, which isn't beside it`);
    } else if (type.kind !== "uint") {
      problems.push(`${at} reads its places from ${field}, not a whole number`);
    }
  } else if (field !== undefined || !isPlaces(places)) {
    problems.push(`${at} gives its places as neither a field nor 0 to 18`);
  }
  return problems;
}

/** A pick of several must fill a list. */
const manyProblems = (at: string, many: unknown, type: CeType): string[] =>
  many !== undefined && type.kind !== "list" && type.kind !== "set"
    ? [`${at} picks several into one value`]
    : [];

/**
 * The fields a pick's or a file's items fill: each a field beside it, named
 * once, that the form doesn't show and the screen doesn't set; none for a
 * pick of several, whose items set nothing.
 */
function fillsProblems(
  level: Level,
  at: string,
  {
    fills,
    many,
  }: { readonly fills?: readonly string[]; readonly many?: unknown }
): string[] {
  const problems: string[] =
    many !== undefined && fills !== undefined && fills.length > 0
      ? [`${at} picks several, so fills nothing`]
      : [];
  const seen = new Set<string>();
  for (const name of fills ?? []) {
    if (seen.has(name)) {
      problems.push(`${at} fills ${name} twice`);
    }
    seen.add(name);
    if (!level.types.has(name)) {
      problems.push(`${at} fills ${name}, which isn't beside it`);
    }
    if (Object.hasOwn(level.filled, name)) {
      problems.push(
        level.filled[name]?.kind === "fixed"
          ? `${at} fills ${name}, which the screen sets too`
          : `${at} fills ${name}, which the form shows`
      );
    }
  }
  return problems;
}

/** A field two picks' items fill, at one level of the body. */
function filledTwiceProblems(
  level: Level,
  prefix: string,
  fields: Readonly<Record<string, DoField>>
): string[] {
  const filler = new Map<string, string>();
  const problems: string[] = [];
  for (const [name, field] of Object.entries(fields)) {
    const fills =
      field.kind === "pick" || field.kind === "file" ? field.fills : undefined;
    for (const filled of new Set(fills)) {
      const first = filler.get(filled);
      if (first === undefined) {
        filler.set(filled, name);
      } else {
        const path = prefix === "" ? filled : `${prefix}.${filled}`;
        problems.push(
          `${level.label}: ${path} is filled by both ${first} and ${name}`
        );
      }
    }
  }
  return problems;
}

/** Problems with the field at `path`, filled as `field`, of codec `type`. */
function fieldProblems(
  level: Level,
  path: string,
  field: DoField,
  type: CeType
): string[] {
  const inner = type.kind === "optional" ? type.inner : type;
  const at = `${level.label}: ${path}`;
  switch (field.kind) {
    case "struct":
      return inner.kind === "struct"
        ? fieldsProblems(
            levelOf(level.label, inner.fields, field.fields),
            path,
            field.fields
          )
        : [`${at} isn't a struct`];
    case "list":
      return inner.kind === "list" || inner.kind === "set"
        ? fieldProblems(
            levelOf(level.label, [], {}),
            `${path}[]`,
            field.item,
            inner.item
          )
        : [`${at} isn't a list`];
    case "account":
      return accountProblems(level, at, field.kinds, inner);
    case "amount":
      return amountProblems(
        level,
        at,
        path.slice(path.lastIndexOf(".") + 1),
        field
      );
    case "flags":
      return [
        ...(inner.kind === "uint" ? [] : [`${at} isn't a whole number`]),
        ...flagsProblems(
          field.bits,
          inner.kind === "uint" ? inner.bits : undefined
        ).map((p) => `${at}: ${p}`),
      ];
    case "pick":
      return [
        ...manyProblems(at, field.many, inner),
        ...(field.read !== undefined && (!level.top || field.many !== undefined)
          ? [`${at} reads its item, but isn't one pick at the body's top`]
          : []),
        ...fillsProblems(level, at, field),
      ];
    case "file":
      return [
        ...manyProblems(at, field.many, inner),
        ...fillsProblems(level, at, field),
      ];
    case "word":
      return inner.kind === "bytesN" && inner.size === 32
        ? []
        : [`${at} isn't a 32-byte word`];
    case "text":
      return textProblems(at, field.bytes !== undefined, inner);
    case "document":
      return field.empty === true && inner.kind !== "bytes"
        ? [`${at} can't be left empty`]
        : [];
    default:
      return [];
  }
}

/** Problems with the fields an entry fills at one level of the body. */
function fieldsProblems(
  level: Level,
  prefix: string,
  fields: Readonly<Record<string, DoField>>
): string[] {
  return [
    ...Object.entries(fields).flatMap(([name, field]) => {
      const path = prefix === "" ? name : `${prefix}.${name}`;
      const type = level.types.get(name);
      return type === undefined
        ? [`${level.label}: no field ${path}`]
        : fieldProblems(level, path, field, type);
    }),
    ...filledTwiceProblems(level, prefix, fields),
  ];
}

/** Its address: a slug of plain words, no spec word, not its op's name. */
function slugProblems({ slug }: DoEntry, op: string): string[] {
  if (!SLUG.test(slug)) {
    return [`${slug}: isn't a slug`];
  }
  const opWords = op.toLowerCase().replaceAll("_", "-");
  return [
    ...slug
      .split("-")
      .filter((word) => SPEC_WORDS.has(word))
      .map((word) => `${slug}: says ${word}`),
    ...(`-${slug}-`.includes(`-${opWords}-`) ? [`${slug}: names ${op}`] : []),
  ];
}

/** Its row: the row of its id and operation, which opens its address. */
function rowProblems(
  { row, slug }: DoEntry,
  op: string,
  rows: readonly RowLink[]
): string[] {
  const href = `${DO}${slug}`;
  const own = rows.find((r) => r.id === row && r.op === op);
  if (own === undefined) {
    return [`${slug}: no row ${row} of ${op}`];
  }
  return own.where.kind === "screen" && own.where.href === href
    ? []
    : [`${slug}: row ${row} doesn't open ${href}`];
}

/**
 * Its forms: two or more forms of the operation `base` encodes, each a
 * case or an action of its own.
 */
function formsProblems(
  entry: DoEntry,
  base: Signed[string]["codec"],
  signed: Signed
): string[] {
  const { slug } = entry;
  const forms = entry.forms ?? [];
  if (forms.length === 0) {
    return entry.formOf === undefined ? [] : [`${slug}: formOf without forms`];
  }
  const problems: string[] = [];
  if (new Set(forms.map((form) => form.op)).size < 2) {
    problems.push(`${slug}: one form is no choice`);
  }
  if (!forms.some((form) => form.op === entry.op)) {
    problems.push(`${slug}: starts on ${entry.op}, not one of its forms`);
  }
  const seen = new Set<string>();
  for (const { op } of forms) {
    if (seen.has(op)) {
      problems.push(`${slug}: form ${op} twice`);
    }
    seen.add(op);
    const form = signed[op];
    if (form === undefined) {
      problems.push(`${slug}: form ${op}, which the page doesn't sign`);
      continue;
    }
    if (
      form.codec.name !== base.name ||
      form.codec.opVersion !== base.opVersion
    ) {
      problems.push(
        `${slug}: form ${op} isn't a form of ${entry.op}'s operation`
      );
    }
    if (form.pair === undefined && form.codec.variantCase === undefined) {
      problems.push(`${slug}: form ${op} has no case or action of its own`);
    }
  }
  return problems;
}

/** The lane and fields it signs `op` with, as itself or as `form`. */
function bodyProblems(
  entry: DoEntry,
  op: SignedOpName,
  form: DoForm | null,
  signed: Signed
): string[] {
  const signs = signed[op];
  if (signs === undefined) {
    return [];
  }
  const label = form === null ? entry.slug : `${entry.slug} as ${op}`;
  const lane = form?.lane ?? entry.lane ?? 0;
  const filled = { ...entry.fields, ...form?.fields };
  return [
    ...(typeof lane === "number" && !signs.lanes.includes(lane)
      ? [`${label}: lane ${lane}`]
      : []),
    ...fieldsProblems(
      levelOf(label, signs.codec.body.fields, filled, true),
      "",
      filled
    ),
  ];
}

/** Its signers: roles its operation takes, and a pick only in role 2. */
function signerProblems(entry: DoEntry): string[] {
  return (entry.signers ?? []).flatMap(({ role, pick }) => {
    const op = ROLES[role];
    if (op === undefined || (op !== null && op !== entry.op)) {
      return [`${entry.slug}: signer role ${role}`];
    }
    return pick !== undefined && role !== 2
      ? [`${entry.slug}: signer role ${role} picks`]
      : [];
  });
}

function oneEntryProblems(
  entry: DoEntry,
  rows: readonly RowLink[],
  signed: Signed
): string[] {
  const signs = signed[entry.op];
  if (signs === undefined) {
    return [`${entry.slug}: signs ${entry.op}, which the page doesn't`];
  }
  const forms = entry.forms ?? [];
  return [
    ...slugProblems(entry, signs.codec.name),
    ...rowProblems(entry, signs.codec.name, rows),
    ...formsProblems(entry, signs.codec, signed),
    ...(forms.length === 0
      ? bodyProblems(entry, entry.op, null, signed)
      : forms.flatMap((form) => bodyProblems(entry, form.op, form, signed))),
    ...signerProblems(entry),
  ];
}

/**
 * Every entry's problems, then each row that opens a /transactions/do
 * address no entry declares for it.
 */
function entryProblems(
  entries: readonly DoEntry[],
  rows: readonly RowLink[] = PAGE_ROWS,
  signed: Signed = SIGNED_OPS
): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const ids = new Set<string>();
  for (const entry of entries) {
    if (slugs.has(entry.slug)) {
      problems.push(`${entry.slug}: twice`);
    }
    if (ids.has(entry.row)) {
      problems.push(`${entry.slug}: row ${entry.row} twice`);
    }
    slugs.add(entry.slug);
    ids.add(entry.row);
    problems.push(...oneEntryProblems(entry, rows, signed));
  }
  for (const { id, where } of rows) {
    const href = where.kind === "screen" ? where.href : "";
    const declared = entries.some(
      (e) => e.row === id && `${DO}${e.slug}` === href
    );
    if (href.startsWith(DO) && !declared) {
      problems.push(`row ${id} opens ${href}, which no entry declares`);
    }
  }
  return problems;
}

/** A row of each entry's operation, with its id, that opens it, but `but`'s. */
const rowsFor = (
  entries: readonly DoEntry[],
  but: readonly string[] = [],
  signed: Signed = SIGNED_OPS
): RowLink[] =>
  entries.flatMap((e) => {
    const signs = signed[e.op];
    return signs === undefined || but.includes(e.slug)
      ? []
      : [
          {
            id: e.row,
            op: signs.codec.name,
            where: { kind: "screen", href: `${DO}${e.slug}` },
          },
        ];
  });

describe("the /transactions/do entries", () => {
  it("each sign an operation the page signs, from a row of their own, at an address of their own", () => {
    expect(entryProblems(DO_ENTRIES)).toEqual([]);
  });

  it("give the wallet group its screens, each from its own row", () => {
    // Making a proposal and answering one stay in the validator app until
    // the validator's whole transaction of a first form is here.
    const wallet: readonly (readonly [row: string, slug: string])[] = [
      ["lock", "lock-wallet"],
      ["rules", "set-signing-rules"],
      ["stop", "cancel-waiting-change"],
      ["recovery", "start-recovery"],
      ["shared", "create-shared-wallet"],
      ["execute", "carry-out-proposal"],
      ["permit", "give-permission"],
      ["permitAccept", "accept-permission"],
      ["permitEnd", "end-permission"],
    ];
    for (const [row, slug] of wallet) {
      expect(
        DO_ENTRIES.filter((e) => e.row === row).map((e) => e.slug)
      ).toEqual([slug]);
    }
    const inApp = PAGE_ROWS.filter(
      (r) => r.op === "PROPOSAL_CREATE" || r.op === "PROPOSAL_APPROVE"
    );
    expect(inApp.map((r) => [r.id, r.where.kind])).toEqual([
      ["propose", "validatorApp"],
      ["approve", "validatorApp"],
    ]);
  });

  it("held back from the page are checked the same, with the row each opens once on it", () => {
    const held = [WITHDRAW_MODEL];
    expect(DO_ENTRIES.filter((e) => held.includes(e))).toEqual([]);
    expect(entryProblems(held, rowsFor(held))).toEqual([]);
  });

  it("are refused for each of those mistakes", () => {
    const release = (row: string, over: Partial<DoEntry>): DoEntry =>
      doEntry({
        op: "HANDLE_RELEASE",
        row,
        slug: "release-handle",
        actor: "identity",
        ...over,
      });
    const entries = [
      release("release", {}),
      release("notSigned", {
        op: "NOT_SIGNED" as SignedOpName,
        slug: "not-signed",
      }),
      release("again", {}),
      release("badSlug", { slug: "Release_Handle" }),
      release("named", { slug: "handle-release" }),
      release("specWord", { slug: "release-profile-handle" }),
      release("specWords", { slug: "release-escrow-nonce" }),
      release("laneTwo", { slug: "release-in-lane-two", lane: 2 }),
      release("otherField", {
        slug: "release-other-field",
        fields: { handle: { kind: "text" } },
      }),
      release("cosigned", {
        slug: "release-cosigned",
        signers: [
          { role: 2, words: "transactions.groups.money", wallets: () => [] },
        ],
      }),
      release("joined", {
        slug: "release-joined",
        signers: [
          { role: 4, words: "transactions.groups.money", wallets: () => [] },
        ],
      }),
      release("cosigned", { slug: "release-same-row" }),
      release("linkedOut", { slug: "release-linked-out" }),
      release("otherRow", { slug: "release-other-row" }),
    ];
    const rows: RowLink[] = [
      ...rowsFor(entries, [
        "release-linked-out",
        "release-other-row",
        "release-same-row",
      ]),
      {
        id: "linkedOut",
        op: "HANDLE_RELEASE",
        where: { kind: "link", href: `${DO}release-linked-out` },
      },
      {
        id: "otherRow",
        op: "HANDLE_CLAIM",
        where: { kind: "screen", href: `${DO}release-other-row` },
      },
      {
        id: "orphan",
        op: "HANDLE_RELEASE",
        where: { kind: "screen", href: `${DO}release-nobody` },
      },
    ];
    expect(entryProblems(entries, rows)).toEqual([
      "not-signed: signs NOT_SIGNED, which the page doesn't",
      "release-handle: twice",
      "Release_Handle: isn't a slug",
      "handle-release: names HANDLE_RELEASE",
      "release-profile-handle: says profile",
      "release-escrow-nonce: says escrow",
      "release-escrow-nonce: says nonce",
      "release-in-lane-two: lane 2",
      "release-other-field: no field handle",
      "release-joined: signer role 4",
      "release-same-row: row cosigned twice",
      "release-same-row: row cosigned doesn't open /transactions/do/release-same-row",
      "release-linked-out: row linkedOut doesn't open /transactions/do/release-linked-out",
      "release-other-row: no row otherRow of HANDLE_RELEASE",
      "row orphan opens /transactions/do/release-nobody, which no entry declares",
    ]);
  });

  it("are checked down to a nested struct's fields, and a lane the body gives waits for the screen", () => {
    const grant = (over: Partial<DoEntry>): DoEntry =>
      doEntry({
        op: "PTDH_GRANT",
        row: "grant",
        slug: "grant",
        actor: "identity",
        lane: () => 7,
        ...over,
      });
    const scope = {
      kind: "struct",
      fields: {
        flags: { kind: "number" },
        categories: { kind: "list", item: { kind: "word" } },
      },
    } as const;
    const grantees = {
      kind: "list",
      item: {
        kind: "struct",
        fields: { kind: { kind: "number" }, id: { kind: "identity" } },
      },
    } as const;
    const entries = [
      grant({ fields: { scope, grantees } }),
      grant({
        row: "scopeExtra",
        slug: "grant-scope-extra",
        fields: {
          scope: { ...scope, fields: { extra: { kind: "text" } } },
        },
      }),
      grant({
        row: "granteeExtra",
        slug: "grant-grantee-extra",
        fields: {
          grantees: {
            kind: "list",
            item: { kind: "struct", fields: { who: { kind: "identity" } } },
          },
        },
      }),
      grant({
        row: "dayStruct",
        slug: "grant-day-struct",
        fields: { endDay: scope },
      }),
      grant({
        row: "scopeList",
        slug: "grant-scope-list",
        fields: { scope: grantees },
      }),
      grant({
        row: "merged",
        slug: "grant-merged",
        signers: [
          { role: 5, words: "transactions.groups.money", wallets: () => [] },
        ],
      }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "grant-scope-extra: no field scope.extra",
      "grant-grantee-extra: no field grantees[].who",
      "grant-day-struct: endDay isn't a struct",
      "grant-scope-list: scope isn't a list",
      "grant-merged: signer role 5",
    ]);
  });

  it("write an account into a 32-byte word, its kind only in a u8 beside it, by codes of their own, read an amount's places and asset beside it, and flag one bit each that fits", () => {
    const grant = (row: string, fields: EntryFields): DoEntry =>
      doEntry({
        op: "PTDH_GRANT",
        row,
        slug: `grant-${row.toLowerCase()}`,
        actor: "identity",
        fields,
      });
    const flags = {
      kind: "flags",
      bits: [
        { value: 2, words: "transactions.groups.money" },
        { value: 4, words: "transactions.groups.money" },
      ],
    } as const;
    const grantee = (id: DoField, kind?: DoField): EntryFields => ({
      grantees: {
        kind: "list",
        item: {
          kind: "struct",
          fields: { id, ...(kind === undefined ? {} : { kind }) },
        },
      },
    });
    const both = { field: "kind", identity: 1, wallet: 2 };
    const entries = [
      grant("good", {
        scope: { kind: "struct", fields: { flags } },
        ...grantee({ kind: "account", kinds: both }),
      }),
      grant("dayAccount", { endDay: { kind: "account" } }),
      grant("wordNotWord", {
        endDay: { kind: "account", kinds: { field: "kind", wallet: 2 } },
      }),
      grant(
        "kindFilled",
        grantee({ kind: "account", kinds: both }, { kind: "number" })
      ),
      grant(
        "kindAway",
        grantee({ kind: "account", kinds: { field: "endDay", identity: 1 } })
      ),
      grant("noCodes", grantee({ kind: "account", kinds: { field: "kind" } })),
      grant(
        "bigCode",
        grantee({ kind: "account", kinds: { field: "kind", wallet: 256 } })
      ),
      grant(
        "oneCode",
        grantee({
          kind: "account",
          kinds: { field: "kind", identity: 2, wallet: 2 },
        })
      ),
      grant("flagBits", {
        scope: {
          kind: "struct",
          fields: {
            flags: {
              kind: "flags",
              bits: [
                { value: 3, words: "transactions.groups.money" },
                { value: 4, words: "transactions.groups.money" },
                { value: 4, words: "transactions.groups.money" },
                { value: 256, words: "transactions.groups.money" },
              ],
            },
          },
        },
      }),
      grant("flagsInList", { grantees: flags }),
      grant("places", {
        amounts: {
          kind: "list",
          item: { kind: "amount", decimals: { places: 18 } },
        },
      }),
      grant("placesSelf", {
        endDay: { kind: "amount", decimals: { field: "endDay" } },
      }),
      grant("placesStruct", {
        endDay: { kind: "amount", decimals: { field: "scope" } },
      }),
      grant("placesAway", {
        amounts: {
          kind: "list",
          item: { kind: "amount", decimals: { field: "endDay" } },
        },
      }),
      grant("placesMany", {
        endDay: { kind: "amount", decimals: { places: 19 } },
      }),
      grant("placesPart", {
        endDay: { kind: "amount", decimals: { places: 1.5 } },
      }),
      // The names-only shape this field once took: refused, not read as a
      // field's name or as a number of places.
      grant("placesBare", {
        endDay: { kind: "amount", decimals: "endDay" } as unknown as DoField,
      }),
      grant("assetAway", {
        endDay: { kind: "amount", asset: "assetId", decimals: { places: 0 } },
      }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "grant-dayaccount: endDay isn't a 32-byte word",
      "grant-wordnotword: endDay isn't a 32-byte word",
      "grant-wordnotword: endDay writes its kind in kind, not a u8 beside it",
      "grant-kindfilled: grantees[].id writes its kind in kind, which is filled too",
      "grant-kindaway: grantees[].id writes its kind in endDay, not a u8 beside it",
      "grant-nocodes: grantees[].id takes no kind",
      "grant-bigcode: grantees[].id has a kind code outside 1 to 255",
      "grant-onecode: grantees[].id gives both kinds one code",
      "grant-flagbits: scope.flags: 3 isn't one bit",
      "grant-flagbits: scope.flags: bit 4 twice",
      "grant-flagbits: scope.flags: bit 256 doesn't fit 8 bits",
      "grant-flagsinlist: grantees isn't a whole number",
      "grant-placesself: endDay reads its places from itself",
      "grant-placesstruct: endDay reads its places from scope, not a whole number",
      "grant-placesaway: amounts[] reads endDay, which isn't beside it",
      "grant-placesmany: endDay gives its places as neither a field nor 0 to 18",
      "grant-placespart: endDay gives its places as neither a field nor 0 to 18",
      "grant-placesbare: endDay gives its places as neither a field nor 0 to 18",
      "grant-assetaway: endDay reads assetId, which isn't beside it",
    ]);
  });

  it("give the places of any asset an amount names, never leaving them to a default", () => {
    const transfer = (row: string, amount: DoField): DoEntry =>
      doEntry({
        op: "BALANCE_TRANSFER",
        row,
        slug: `transfer-${row.toLowerCase()}`,
        actor: "wallet",
        fields: { amount },
      });
    const entries = [
      transfer("whole", {
        kind: "amount",
        asset: "assetId",
        decimals: { places: 0 },
      }),
      transfer("currency", { kind: "amount" }),
      // Its type asks for places with an asset; written around the type,
      // an amount without them is still refused here.
      transfer("noPlaces", {
        kind: "amount",
        asset: "assetId",
      } as unknown as DoField),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "transfer-noplaces: amount reads an asset's amount, but not its places",
    ]);
  });

  it("read an amount's places from another whole number beside it, never from itself", () => {
    // A made-up operation with two whole numbers at its body's top, so one
    // can give the other's places.
    withExampleFamily(({ SIGNED_OPS: signed }) => {
      const propose = (row: string, decimals: string): DoEntry =>
        doEntry({
          op: "EXAMPLE_PROPOSE_PAYMENT" as SignedOpName,
          row,
          slug: `propose-${row.toLowerCase()}`,
          actor: "identity",
          fields: { opType: { kind: "amount", decimals: { field: decimals } } },
        });
      const entries = [
        propose("beside", "opVersion"),
        propose("self", "opType"),
      ];
      expect(
        entryProblems(entries, rowsFor(entries, [], signed), signed)
      ).toEqual(["propose-self: opType reads its places from itself"]);
    });
  });

  it("write an account's kind only in a field no pick's item fills", () => {
    const transfer = (row: string, fields: EntryFields): DoEntry =>
      doEntry({
        op: "BALANCE_TRANSFER",
        row,
        slug: `transfer-${row.toLowerCase()}`,
        actor: "wallet",
        fields,
      });
    const recipient: DoField = {
      kind: "account",
      kinds: { field: "recipientKind", identity: 1, wallet: 2 },
    };
    const items = () => [];
    const entries = [
      transfer("kindOwn", {
        recipient,
        assetId: { kind: "pick", items, fills: ["memo"] },
      }),
      transfer("kindPicked", {
        recipient,
        assetId: { kind: "pick", items, fills: ["recipientKind"] },
      }),
      transfer("kindFiled", {
        recipient,
        assetId: { kind: "file", read: () => [], fills: ["recipientKind"] },
      }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "transfer-kindpicked: recipient writes its kind in recipientKind, which is filled too",
      "transfer-kindfiled: recipient writes its kind in recipientKind, which is filled too",
    ]);
  });

  it("pick several only into a list, read a picked item only at the body's top, and leave a document empty only in bytes", () => {
    const items = () => [];
    const grant = (row: string, fields: EntryFields): DoEntry =>
      doEntry({
        op: "PTDH_GRANT",
        row,
        slug: `grant-${row.toLowerCase()}`,
        actor: "identity",
        fields,
      });
    const read = () => Promise.resolve(null);
    const entries = [
      grant("good", {
        endDay: { kind: "pick", items, read },
        amounts: { kind: "pick", items, many: "ordered" },
      }),
      grant("manyOne", { endDay: { kind: "pick", items, many: "any" } }),
      grant("fileOne", {
        endDay: { kind: "file", read: () => [], many: "any" },
      }),
      grant("readMany", {
        amounts: { kind: "pick", items, many: "any", read },
      }),
      grant("readDeep", {
        scope: {
          kind: "struct",
          fields: { flags: { kind: "pick", items, read } },
        },
      }),
      grant("emptyDay", { endDay: { kind: "document", empty: true } }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "grant-manyone: endDay picks several into one value",
      "grant-fileone: endDay picks several into one value",
      "grant-readmany: amounts reads its item, but isn't one pick at the body's top",
      "grant-readdeep: scope.flags reads its item, but isn't one pick at the body's top",
      "grant-emptyday: endDay can't be left empty",
    ]);
  });

  it("fill from a pick only fields beside it that the form doesn't show, type a word only into a 32-byte one, and encode text only into bytes", () => {
    const items = () => [];
    const grant = (row: string, fields: EntryFields): DoEntry =>
      doEntry({
        op: "PTDH_GRANT",
        row,
        slug: `grant-${row.toLowerCase()}`,
        actor: "identity",
        fields,
      });
    const create = (row: string, fields: EntryFields): DoEntry =>
      doEntry({
        op: "IDENTITY_CREATE",
        row,
        slug: `create-${row.toLowerCase()}`,
        actor: "wallet",
        fields,
      });
    const encode = () => null;
    const entries = [
      grant("good", {
        endDay: { kind: "pick", items, fills: ["amounts"] },
        scope: {
          kind: "struct",
          fields: {
            flags: { kind: "file", read: () => [], fills: ["categories"] },
          },
        },
        grantees: {
          kind: "list",
          item: { kind: "struct", fields: { id: { kind: "word" } } },
        },
      }),
      grant("fillsShown", {
        endDay: { kind: "pick", items, fills: ["amounts"] },
        amounts: { kind: "number" },
      }),
      grant("fillsItself", {
        endDay: { kind: "pick", items, fills: ["endDay"] },
      }),
      grant("fillsSet", {
        endDay: { kind: "pick", items, fills: ["amounts"] },
        amounts: { kind: "fixed", value: () => [] },
      }),
      grant("fillsShownDeep", {
        scope: {
          kind: "struct",
          fields: {
            flags: { kind: "pick", items, fills: ["waves"] },
            waves: { kind: "list", item: { kind: "word" } },
          },
        },
      }),
      grant("fillsAway", {
        endDay: { kind: "file", read: () => [], fills: ["assetId", "flags"] },
      }),
      grant("fillsTwice", {
        endDay: { kind: "pick", items, fills: ["amounts", "amounts"] },
      }),
      grant("fillsMany", {
        amounts: { kind: "pick", items, many: "any", fills: ["endDay"] },
      }),
      grant("twoFill", {
        endDay: { kind: "pick", items, fills: ["amounts"] },
        grantees: { kind: "pick", items, fills: ["amounts"] },
      }),
      grant("wordDay", { endDay: { kind: "word" } }),
      create("made", {
        profileDocCid: { kind: "text", bytes: encode },
        legacyId: { kind: "text", bytes: encode },
      }),
      create("wordShort", { legacyId: { kind: "word" } }),
      create("handleBytes", { handle: { kind: "text", bytes: encode } }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "grant-fillsshown: endDay fills amounts, which the form shows",
      "grant-fillsitself: endDay fills endDay, which the form shows",
      "grant-fillsset: endDay fills amounts, which the screen sets too",
      "grant-fillsshowndeep: scope.flags fills waves, which the form shows",
      "grant-fillsaway: endDay fills assetId, which isn't beside it",
      "grant-fillsaway: endDay fills flags, which isn't beside it",
      "grant-fillstwice: endDay fills amounts twice",
      "grant-fillsmany: amounts picks several, so fills nothing",
      "grant-twofill: amounts is filled by both endDay and grantees",
      "grant-wordday: endDay isn't a 32-byte word",
      "create-wordshort: legacyId isn't a 32-byte word",
      "create-handlebytes: handle encodes its text to bytes, but isn't a bytes field",
    ]);
  });

  it("put text into a bytes field only through its own encoding, never as a string", () => {
    const create = (row: string, fields: EntryFields): DoEntry =>
      doEntry({
        op: "IDENTITY_CREATE",
        row,
        slug: `create-${row.toLowerCase()}`,
        actor: "wallet",
        fields,
      });
    const entries = [
      create("encoded", {
        profileDocCid: { kind: "text", bytes: () => null },
        handle: { kind: "text" },
      }),
      create("plainCid", { profileDocCid: { kind: "text" } }),
      create("plainId", { legacyId: { kind: "text" } }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "create-plaincid: profileDocCid fills a bytes field, but doesn't encode its text to bytes",
      "create-plainid: legacyId fills a bytes field, but doesn't encode its text to bytes",
    ]);
  });

  it("let only role 2 pick who signs", () => {
    const pick = { complete: () => true, helps: () => true };
    const entries = [
      doEntry({
        op: "IDENTITY_JOIN",
        row: "join",
        slug: "join-wallet",
        actor: "identity",
        signers: [
          {
            role: 2,
            words: "transactions.groups.money",
            wallets: () => [],
            pick,
          },
          {
            role: 4,
            words: "transactions.groups.money",
            wallets: () => [],
            pick,
          },
        ],
      }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "join-wallet: signer role 4 picks",
    ]);
  });

  it("give an operation of several forms one entry, its forms each a case or an action of that operation", () => {
    withExampleFamily(({ SIGNED_OPS: signed }) => {
      const say = { words: "transactions.groups.money" } as const;
      const one = "EXAMPLE_CHOICE_ONE" as SignedOpName;
      const two = "EXAMPLE_CHOICE_TWO" as SignedOpName;
      const choose = (row: string, over: Partial<DoEntry>): DoEntry =>
        doEntry({
          op: one,
          row,
          slug: `choose-${row.toLowerCase()}`,
          actor: "identity",
          forms: [
            { op: one, say },
            { op: two, say, fields: { amount: { kind: "number" } } },
          ],
          ...over,
        });
      const entries = [
        choose("good", {}),
        choose("oneForm", { forms: [{ op: one, say }] }),
        choose("startsElsewhere", {
          op: "EXAMPLE_PAYMENT" as SignedOpName,
          forms: [
            { op: one, say },
            { op: two, say },
          ],
        }),
        choose("otherOperation", {
          forms: [
            { op: one, say },
            { op: "EXAMPLE_PAYMENT" as SignedOpName, say },
          ],
        }),
        choose("twice", {
          forms: [
            { op: one, say },
            { op: one, say },
          ],
        }),
        choose("unsigned", {
          forms: [
            { op: one, say },
            { op: "NOT_SIGNED" as SignedOpName, say },
          ],
        }),
        choose("formField", {
          forms: [
            { op: one, say, fields: { amount: { kind: "number" } } },
            { op: two, say, lane: 2 },
          ],
        }),
        choose("noForms", { forms: [], formOf: () => one }),
      ];
      expect(
        entryProblems(entries, rowsFor(entries, [], signed), signed)
      ).toEqual([
        "choose-oneform: one form is no choice",
        "choose-startselsewhere: starts on EXAMPLE_PAYMENT, not one of its forms",
        "choose-startselsewhere: form EXAMPLE_CHOICE_ONE isn't a form of EXAMPLE_PAYMENT's operation",
        "choose-startselsewhere: form EXAMPLE_CHOICE_TWO isn't a form of EXAMPLE_PAYMENT's operation",
        "choose-otheroperation: form EXAMPLE_PAYMENT isn't a form of EXAMPLE_CHOICE_ONE's operation",
        "choose-otheroperation: form EXAMPLE_PAYMENT has no case or action of its own",
        "choose-otheroperation as EXAMPLE_PAYMENT: lane 0",
        "choose-twice: one form is no choice",
        "choose-twice: form EXAMPLE_CHOICE_ONE twice",
        "choose-unsigned: form NOT_SIGNED, which the page doesn't sign",
        "choose-formfield as EXAMPLE_CHOICE_ONE: no field amount",
        "choose-formfield as EXAMPLE_CHOICE_TWO: lane 2",
        "choose-noforms: formOf without forms",
      ]);
    });
  });
});

describe("an entry's notes beside the form", () => {
  it("give an amount and a date as values for the screen to write, never as text", () => {
    // Made-up figures: an amount of 2.5 in 18 places, and a day.
    const units = 2_500_000_000_000_000_000n;
    const fee: DoSayValue = { kind: "amount", units };
    const until: DoSayValue = { kind: "date", ms: Date.UTC(2027, 0, 15) };
    const entry = doEntry({
      op: "HANDLE_RELEASE",
      row: "release",
      slug: "release-handle",
      actor: "identity",
      reads: () => Promise.resolve({ fee: units }),
      notes: (_body, reads) => [
        {
          words: "transactions.groups.assets",
          values: { fee: { kind: "amount", units: reads.fee }, until },
        },
      ],
    });
    const ctx = {
      wallet: null,
      identity: null,
      params: {},
      signal: new AbortController().signal,
    };
    expect(entry.notes?.({}, { fee: units }, ctx, {})).toEqual([
      { words: "transactions.groups.assets", values: { fee, until } },
    ]);
  });
});

describe("a screen for an operation the chain opens at a later rule version", () => {
  it("is told the chain doesn't take it yet while GET /v1/ops gives a rule version below that one", () => {
    const later = {
      ...EXAMPLE_FAMILY,
      ops: {
        ...EXAMPLE_FAMILY.ops,
        EXAMPLE_PAYMENT: {
          ...EXAMPLE_FAMILY.ops.EXAMPLE_PAYMENT,
          fromRule: 18,
        },
      },
    };
    withExampleFamily(() => {
      const { notOpenYet: isolated } =
        require("@/lib/chain-transactions/signedOps") as {
          notOpenYet: typeof notOpenYet;
        };
      const op = "EXAMPLE_PAYMENT" as SignedOpName;
      expect([16, 17, 18, 19].map((rule) => isolated(op, rule))).toEqual([
        true,
        true,
        false,
        false,
      ]);
      expect(isolated("EXAMPLE_BATCH" as SignedOpName, 1)).toBe(false);
    }, later);
    expect(notOpenYet("BALANCE_TRANSFER", 1)).toBe(false);
  });
});
