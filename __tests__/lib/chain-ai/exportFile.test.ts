/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Hex } from "viem";

import { decodeCe, encodeCe } from "@/lib/chain/codec/ce";
import type { CeType } from "@/lib/chain/codec/schema";
import {
  exportDraftProblem,
  readExportFile,
  type DraftLimits,
  type DraftProblem,
  type ExportFile,
  type ExportForm,
  type ExportProblem,
} from "@/lib/chain-ai/exportFile";
import {
  aiBodyCe,
  MODEL_REGISTER,
  PROVIDER_REGISTER,
  PROVIDER_UPDATE,
  SERVING_GRANT_OWN,
  SERVING_GRANT_POST,
  type AiOperation,
} from "@/lib/chain-ai/ops";
import type { ChainTypedData } from "@/lib/chain-identity/gateway";

import { AI_NETWORK_ID, AI_VECTORS } from "./fixtures/aiOpVectors";

/**
 * 6529 AI's export files (lib/chain-ai/exportFile.ts). fixtures/export
 * holds 6529 AI's examples (docs/chain-export on its main at c1c7c333), each made
 * from an accepted vector of the 6529 chain:
 * - grant-form-1.json, sha256 e3064e6b…: SERVING_GRANT's signed form;
 * - grant-form-2.json, sha256 faae44ff…: SERVING_GRANT's own form;
 * - model.json, sha256 bdd60611…: MODEL_REGISTER;
 * - provider-register.json, sha256 7877d87f…: PROVIDER_REGISTER;
 * - provider-update.json, sha256 974b70b4…: PROVIDER_UPDATE, a pause.
 *
 * provider-register-no-document.json is made here from
 * provider-register.json, with docCid "0x" and docHash zero, as 6529 AI
 * writes a provider that names no document. All of it is test data on the
 * test vectors' network.
 */

type Obj = Record<string, unknown>;

const FIXTURES = path.join(__dirname, "fixtures", "export");
const text = (name: string): string =>
  readFileSync(path.join(FIXTURES, name), "utf8");
const json = (name: string): Obj => JSON.parse(text(name)) as Obj;

const ZERO: Hex = `0x${"00".repeat(32)}`;
const ONE: Hex = `0x${"00".repeat(31)}01`;
const word = (address: string): Hex =>
  `0x${"00".repeat(12)}${address.slice(2)}`;
const PROVIDER = "0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826";
const PAYER = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const OWN_WALLET = "0x2b5ad5c4795c026514f8317c7a215e218dccd6cf";

/** The body of `PROVIDER_UPDATE accepted: pause`, vector 34 of the providers' file. */
const PAUSE_CE_BODY: Hex =
  "0x000000010301000000240155122076961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b76961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b010000000100000027bd033ba23217d564f65e288b6ad9c9bbc5d25a20985dbb2bfee2a9b5577189b6c39497660311b1";

const OPS: Readonly<Record<ExportForm, AiOperation>> = {
  MODEL_REGISTER,
  PROVIDER_REGISTER,
  PROVIDER_UPDATE,
  SERVING_GRANT_POST,
  SERVING_GRANT_OWN,
};

const EXAMPLES: readonly (readonly [
  string,
  ExportForm,
  string,
  number | null,
  Hex,
])[] = [
  [
    "grant-form-1.json",
    "SERVING_GRANT_POST",
    PAYER,
    1_797_416_400_999,
    AI_VECTORS.SERVING_GRANT_POST.ceBody,
  ],
  [
    "grant-form-2.json",
    "SERVING_GRANT_OWN",
    OWN_WALLET,
    1_797_416_400_000,
    AI_VECTORS.SERVING_GRANT_OWN.ceBody,
  ],
  [
    "model.json",
    "MODEL_REGISTER",
    "0x6813eb9362372eef6200f3b1dbc3f819671cba69",
    null,
    AI_VECTORS.MODEL_REGISTER.ceBody,
  ],
  [
    "provider-register.json",
    "PROVIDER_REGISTER",
    PROVIDER,
    null,
    AI_VECTORS.PROVIDER_REGISTER.ceBody,
  ],
  ["provider-update.json", "PROVIDER_UPDATE", PROVIDER, null, PAUSE_CE_BODY],
];
const NAMES = [
  ...EXAMPLES.map(([name]) => name),
  "provider-register-no-document.json",
];

function read(file: string): ExportFile {
  const { file: got, problem } = readExportFile(file);
  expect(problem).toBeNull();
  if (got === null) {
    throw new Error("the file wasn't read");
  }
  return got;
}

/** A copy of example `name`, changed by `edit`, as text. */
function edited(
  name: string,
  edit: (file: Obj, draft: Obj, body: Obj) => void
): string {
  const file = json(name);
  const draft = file["draft"] as Obj;
  edit(file, draft, draft["body"] as Obj);
  return JSON.stringify(file);
}

const KEY_1 =
  "0x9d947eab6d88e75aeba5d3dadf53bd7b40a56ea0e2986cdd35b1cac650eee41d";
const AUDIT_REF = {
  intFilesRoot: ONE,
  intSpecSha256: ONE,
  intrefBuild: ONE,
  commitScheme: 1,
  proverConfigRoot: ONE,
  maxContext: 8192,
  decodeModes: 1,
  proofKinds: [1],
};

describe("6529 AI's export file", () => {
  it.each(EXAMPLES)(
    "reads %s as %s, for %s",
    (name, form, account, postBefore, ceBody) => {
      const file = read(text(name));
      expect(file).toMatchObject({
        form,
        network: AI_NETWORK_ID,
        account,
        postBefore,
      });
      expect(aiBodyCe(OPS[form], file.body as never)).toBe(ceBody);
    }
  );

  it("gives the bodies of the accepted vectors they were made from", () => {
    expect(read(text("grant-form-1.json")).body).toEqual(
      AI_VECTORS.SERVING_GRANT_POST.body
    );
    expect(read(text("grant-form-2.json")).body).toEqual(
      AI_VECTORS.SERVING_GRANT_OWN.body
    );
    expect(read(text("model.json")).body).toEqual(
      AI_VECTORS.MODEL_REGISTER.body
    );
    expect(read(text("provider-register.json")).body).toEqual(
      AI_VECTORS.PROVIDER_REGISTER.body
    );
  });

  it.each(NAMES)("gives %s a body the codec writes and reads back", (name) => {
    const file = read(text(name));
    const type = OPS[file.form].body;
    expect(decodeCe<CeType>(type, encodeCe<CeType>(type, file.body))).toEqual(
      file.body
    );
  });

  it("takes a provider that names no document", () => {
    const file = read(text("provider-register-no-document.json"));
    expect(file.body).toEqual({
      ...AI_VECTORS.PROVIDER_REGISTER.body,
      docCid: "0x",
      docHash: ZERO,
    });
    const register = json("provider-register.json");
    const none = json("provider-register-no-document.json");
    const draft = register["draft"] as Obj;
    expect(none).toEqual({
      ...register,
      draft: {
        ...draft,
        body: { ...(draft["body"] as Obj), docCid: "0x", docHash: ZERO },
      },
    });
  });

  it("reads a model's reference to its proved build", () => {
    const file = read(
      edited("model.json", (_f, _d, body) => {
        body["auditRef"] = [AUDIT_REF];
      })
    );
    expect(file.body["auditRef"]).toEqual([AUDIT_REF]);
  });

  const BROKEN: readonly (readonly [string, ExportProblem, string])[] = [
    ["text that isn't JSON", "notObject", "{"],
    ["no text", "notObject", ""],
    ["a list", "notObject", "[]"],
    ["null", "notObject", "null"],
    ["a string", "notObject", '"6529-ai chain draft 1"'],
    [
      "a newer format",
      "format",
      edited("model.json", (f) => {
        f["format"] = "6529-ai chain draft 2";
      }),
    ],
    [
      "no format",
      "format",
      edited("model.json", (f) => {
        delete f["format"];
      }),
    ],
    [
      "a format with a space",
      "format",
      edited("model.json", (f) => {
        f["format"] = "6529-ai chain draft 1 ";
      }),
    ],
    [
      "an operation no file holds",
      "op",
      edited("model.json", (f) => {
        f["op"] = "MODEL_WITHDRAW";
      }),
    ],
    [
      "an operation in small letters",
      "op",
      edited("grant-form-2.json", (f) => {
        f["op"] = "serving_grant";
      }),
    ],
    [
      "an operation named for an object's own key",
      "op",
      edited("model.json", (f) => {
        f["op"] = "toString";
      }),
    ],
    [
      "no operation",
      "op",
      edited("model.json", (f) => {
        delete f["op"];
      }),
    ],
    [
      "a field the format doesn't name",
      "fields",
      edited("model.json", (f) => {
        f["note"] = "x";
      }),
    ],
    [
      "a draft field the format doesn't name",
      "fields",
      edited("model.json", (_f, d) => {
        d["validForMs"] = 3_600_000;
      }),
    ],
    [
      "a grant with no end",
      "fields",
      edited("grant-form-2.json", (f) => {
        delete f["postBefore"];
      }),
    ],
    [
      "a model with an end",
      "fields",
      edited("model.json", (f) => {
        f["postBefore"] = 1_797_416_400_000;
      }),
    ],
    [
      "a model with a form",
      "fields",
      edited("model.json", (_f, d) => {
        d["variantCase"] = 1;
      }),
    ],
    [
      "a grant with no form",
      "fields",
      edited("grant-form-2.json", (_f, d) => {
        delete d["variantCase"];
      }),
    ],
    [
      "a draft that is a list",
      "fields",
      edited("model.json", (f) => {
        f["draft"] = [];
      }),
    ],
    [
      "no network",
      "fields",
      edited("model.json", (f) => {
        delete f["network"];
      }),
    ],
    [
      "a network in capitals",
      "network",
      edited("model.json", (f) => {
        f["network"] = AI_NETWORK_ID.toUpperCase().replace("0X", "0x");
      }),
    ],
    [
      "a network of 31 bytes",
      "network",
      edited("model.json", (f) => {
        f["network"] = AI_NETWORK_ID.slice(0, -2);
      }),
    ],
    [
      "a network with no 0x",
      "network",
      edited("model.json", (f) => {
        f["network"] = AI_NETWORK_ID.slice(2);
      }),
    ],
    [
      "an account in capitals",
      "account",
      edited("provider-register.json", (f) => {
        f["account"] = PROVIDER.toUpperCase().replace("0X", "0x");
      }),
    ],
    [
      "an account of 21 bytes",
      "account",
      edited("provider-register.json", (f) => {
        f["account"] = `${PROVIDER}00`;
      }),
    ],
    [
      "another operation's code",
      "opType",
      edited("grant-form-2.json", (_f, d) => {
        d["opType"] = "0x1001";
      }),
    ],
    [
      "a code with a capital X",
      "opType",
      edited("grant-form-2.json", (_f, d) => {
        d["opType"] = "0X1009";
      }),
    ],
    [
      "a code as a number",
      "opType",
      edited("model.json", (_f, d) => {
        d["opType"] = 0x1001;
      }),
    ],
    [
      "a form the chain has no case for",
      "variantCase",
      edited("grant-form-2.json", (_f, d) => {
        d["variantCase"] = 3;
      }),
    ],
    [
      "a form as a string",
      "variantCase",
      edited("grant-form-2.json", (_f, d) => {
        d["variantCase"] = "2";
      }),
    ],
    [
      "an identity's principal",
      "principal",
      edited("model.json", (_f, d) => {
        d["principal"] = ONE;
      }),
    ],
    [
      "a session key",
      "keyType",
      edited("model.json", (_f, d) => {
        d["keyType"] = 2;
      }),
    ],
    [
      "a key type as a string",
      "keyType",
      edited("model.json", (_f, d) => {
        d["keyType"] = "1";
      }),
    ],
    [
      "a signer other than the account",
      "signer",
      edited("provider-register.json", (_f, d) => {
        d["signer"] = PAYER;
      }),
    ],
    [
      "a signer in capitals",
      "signer",
      edited("provider-register.json", (_f, d) => {
        d["signer"] = PROVIDER.toUpperCase().replace("0X", "0x");
      }),
    ],
    [
      "a body field the operation doesn't have",
      "body",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["note"] = 1;
      }),
    ],
    [
      "a body with a field missing",
      "body",
      edited("grant-form-2.json", (_f, _d, b) => {
        delete b["keyCount"];
      }),
    ],
    [
      "an integer of 64 bits as a number",
      "body",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["authVersion"] = 1;
      }),
    ],
    [
      "a small integer as a string",
      "body",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["keyCount"] = "1";
      }),
    ],
    [
      "a decimal string with a leading zero",
      "body",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["authVersion"] = "01";
      }),
    ],
    [
      "a key in capitals",
      "body",
      edited("grant-form-1.json", (_f, _d, b) => {
        b["keys"] = [KEY_1.toUpperCase().replace("0X", "0x"), KEY_1];
      }),
    ],
    [
      "a count too large for its field",
      "body",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["keyCount"] = 256;
      }),
    ],
    [
      "a negative number",
      "body",
      edited("model.json", (_f, _d, b) => {
        b["kind"] = -1;
      }),
    ],
    [
      "four contacts",
      "body",
      edited("provider-register.json", (_f, _d, b) => {
        b["contact"] = ["0x04", "0x05", "0x06", "0x07"];
      }),
    ],
    [
      "a contact that isn't hex",
      "body",
      edited("provider-register.json", (_f, _d, b) => {
        b["contact"] = [4];
      }),
    ],
    [
      "a document hash of 31 bytes",
      "body",
      edited("provider-register.json", (_f, _d, b) => {
        b["docHash"] = ZERO.slice(0, -2);
      }),
    ],
    [
      "a build reference with a field the struct doesn't have",
      "body",
      edited("model.json", (_f, _d, b) => {
        b["auditRef"] = [{ ...AUDIT_REF, note: 1 }];
      }),
    ],
    [
      "a top-level end as a string",
      "postBefore",
      edited("grant-form-2.json", (f) => {
        f["postBefore"] = "1797416400000";
      }),
    ],
    [
      "a top-level end a millisecond later than the body's",
      "postBefore",
      edited("grant-form-1.json", (f) => {
        f["postBefore"] = 1_797_416_401_000;
      }),
    ],
    [
      "an end in seconds a second later",
      "postBeforeSeconds",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["postBeforeSeconds"] = "1797416401";
      }),
    ],
    [
      "an end in seconds written in milliseconds",
      "postBeforeSeconds",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["postBeforeSeconds"] = "1797416400000";
      }),
    ],
    [
      "an own grant for another account",
      "ownAccount",
      edited("grant-form-2.json", (_f, _d, b) => {
        b["account"] = PROVIDER;
      }),
    ],
  ];

  it.each(BROKEN)("refuses %s: %s", (_name, problem, file) => {
    expect(readExportFile(file)).toEqual({ file: null, problem });
  });

  it("names the first check a file fails", () => {
    const file = edited("grant-form-2.json", (f, d, b) => {
      d["signer"] = PAYER;
      b["note"] = 1;
      f["postBefore"] = 1;
    });
    expect(readExportFile(file).problem).toBe("signer");
  });
});

/** A time when both grants are open: 15 December 2026, 13:20 UTC. */
const NOW = 1_797_340_800_000;
const LIMITS: DraftLimits = {
  mostFee: 100_000_000_000_000_000n,
  now: NOW,
};

/** The header a chain API drafts for `account`, as typed data writes it. */
const headerFor = (account: string): Obj => ({
  ruleVersion: 16,
  principal: ZERO,
  keyType: 1,
  keyId: word(account),
  authRef: ZERO,
  nonceLane: 0,
  nonce: "6",
  notBefore: String(NOW - 1000),
  expiresAt: String(NOW + 3_599_000),
  ethRefNumber: "0",
  ethRefHash: ZERO,
  feeMode: 3,
  sponsorRef: ZERO,
  maxFee: "50000000000000000",
  maxWork: "132000",
  tipPerRU: "0",
});

/** The typed data a chain API drafts from example `name`, changed by `edit`. */
function drafted(
  name: string,
  edit: (domain: Obj, header: Obj, body: Obj) => void = () => undefined
): ChainTypedData {
  const file = json(name);
  const draft = file["draft"] as Obj;
  const domain: Obj = {
    name: "6529 Network",
    version: "1",
    salt: file["network"],
  };
  const header = headerFor(file["account"] as string);
  const body = structuredClone(draft["body"]) as Obj;
  edit(domain, header, body);
  return {
    domain,
    primaryType: OPS[read(text(name)).form].primaryType,
    types: {},
    message: { header, body },
  } as unknown as ChainTypedData;
}

const problemOf = (
  name: string,
  edit?: (domain: Obj, header: Obj, body: Obj) => void,
  limits: DraftLimits = LIMITS
): DraftProblem | null =>
  exportDraftProblem(read(text(name)), drafted(name, edit), limits);

describe("the draft a chain API makes from an export file", () => {
  it.each(NAMES)("is signed when it is %s's transaction", (name) => {
    expect(problemOf(name)).toBeNull();
  });

  it("compares values: hex in either case, and a number the same as its decimal string", () => {
    expect(
      problemOf("grant-form-1.json", (domain, header, body) => {
        domain["salt"] = AI_NETWORK_ID.toUpperCase().replace("0X", "0x");
        header["keyId"] = word(PAYER).toUpperCase().replace("0X", "0x");
        header["nonce"] = 6;
        header["feeMode"] = "3";
        header["tipPerRU"] = 0;
        body["authVersion"] = 1;
        body["keyCount"] = "2";
        body["postBefore"] = 1_797_416_400_999;
        body["keys"] = [
          KEY_1.toUpperCase().replace("0X", "0x"),
          (body["keys"] as string[])[1],
        ];
      })
    ).toBeNull();
  });

  it("takes a window of a day, opening up to ten minutes ahead of this clock", () => {
    expect(
      problemOf("model.json", (_d, header) => {
        header["notBefore"] = String(NOW + 600_000);
        header["expiresAt"] = String(NOW + 600_000 + 86_400_000);
      })
    ).toBeNull();
  });

  const MISMATCHES: readonly (readonly [
    string,
    DraftProblem,
    string,
    (domain: Obj, header: Obj, body: Obj) => void,
  ])[] = [
    [
      "another network",
      "salt",
      "model.json",
      (domain) => {
        domain["salt"] = ONE;
      },
    ],
    [
      "no network",
      "salt",
      "model.json",
      (domain) => {
        delete domain["salt"];
      },
    ],
    [
      "a key one byte off",
      "body",
      "grant-form-1.json",
      (_d, _h, body) => {
        body["keys"] = [
          `${KEY_1.slice(0, -2)}1e`,
          (body["keys"] as string[])[1],
        ];
      },
    ],
    [
      "a body field the operation doesn't have",
      "body",
      "grant-form-2.json",
      (_d, _h, body) => {
        body["note"] = 1;
      },
    ],
    [
      "a body with a field missing",
      "body",
      "grant-form-2.json",
      (_d, _h, body) => {
        delete body["postBeforeSeconds"];
      },
    ],
    [
      "another count of keys",
      "body",
      "grant-form-2.json",
      (_d, _h, body) => {
        body["keyCount"] = 2;
      },
    ],
    [
      "a build reference the file doesn't have",
      "body",
      "model.json",
      (_d, _h, body) => {
        body["auditRef"] = [AUDIT_REF];
      },
    ],
    [
      "a provider document the file doesn't name",
      "body",
      "provider-register-no-document.json",
      (_d, _h, body) => {
        body["docHash"] = ONE;
      },
    ],
    [
      "another pause",
      "body",
      "provider-update.json",
      (_d, _h, body) => {
        body["pause"] = 2;
      },
    ],
    [
      "an authRef",
      "header",
      "model.json",
      (_d, header) => {
        header["authRef"] = ONE;
      },
    ],
    [
      "a sponsor",
      "header",
      "model.json",
      (_d, header) => {
        header["sponsorRef"] = ONE;
      },
    ],
    [
      "an Ethereum block hash",
      "header",
      "model.json",
      (_d, header) => {
        header["ethRefHash"] = ONE;
      },
    ],
    [
      "an Ethereum block number",
      "header",
      "model.json",
      (_d, header) => {
        header["ethRefNumber"] = "1";
      },
    ],
    [
      "a nonceLane of 1",
      "header",
      "model.json",
      (_d, header) => {
        header["nonceLane"] = 1;
      },
    ],
    [
      "a tip",
      "header",
      "model.json",
      (_d, header) => {
        header["tipPerRU"] = "1";
      },
    ],
    [
      "a fee a sponsor pays",
      "header",
      "model.json",
      (_d, header) => {
        header["feeMode"] = 1;
      },
    ],
    [
      "fee mode 2",
      "header",
      "model.json",
      (_d, header) => {
        header["feeMode"] = 2;
      },
    ],
    [
      "a header field the chain doesn't have",
      "header",
      "model.json",
      (_d, header) => {
        header["note"] = 1;
      },
    ],
    [
      "a keyId that is the bare address",
      "header",
      "provider-register.json",
      (_d, header) => {
        header["keyId"] = PROVIDER;
      },
    ],
    [
      "an identity's principal",
      "signer",
      "model.json",
      (_d, header) => {
        header["principal"] = ONE;
      },
    ],
    [
      "a session key",
      "signer",
      "model.json",
      (_d, header) => {
        header["keyType"] = 2;
      },
    ],
    [
      "another wallet's keyId",
      "signer",
      "provider-register.json",
      (_d, header) => {
        header["keyId"] = word(PAYER);
      },
    ],
    [
      "a keyId with other bytes before the address",
      "signer",
      "provider-register.json",
      (_d, header) => {
        header["keyId"] = `0x${"11".repeat(12)}${PROVIDER.slice(2)}`;
      },
    ],
    [
      "the grant's provider as signer in place of the poster",
      "signer",
      "grant-form-1.json",
      (_d, header) => {
        header["keyId"] = word(PROVIDER);
      },
    ],
    [
      "a fee limit above the one shown",
      "fee",
      "model.json",
      (_d, header) => {
        header["maxFee"] = "100000000000000001";
      },
    ],
    [
      "a window that opens more than ten minutes ahead",
      "window",
      "model.json",
      (_d, header) => {
        header["notBefore"] = String(NOW + 600_001);
      },
    ],
    [
      "a window that has closed",
      "window",
      "model.json",
      (_d, header) => {
        header["notBefore"] = String(NOW - 3_600_000);
        header["expiresAt"] = String(NOW);
      },
    ],
    [
      "a window longer than a day",
      "window",
      "model.json",
      (_d, header) => {
        header["expiresAt"] = String(NOW - 1000 + 86_400_001);
      },
    ],
    [
      "a window that ends before it opens",
      "window",
      "model.json",
      (_d, header) => {
        header["notBefore"] = String(NOW + 120_000);
        header["expiresAt"] = String(NOW + 60_000);
      },
    ],
  ];

  it.each(MISMATCHES)(
    "isn't signed with %s: %s",
    (_name, problem, file, edit) => {
      expect(problemOf(file, edit)).toBe(problem);
    }
  );

  it("isn't signed when the page showed no fee", () => {
    expect(
      problemOf("model.json", undefined, { mostFee: null, now: NOW })
    ).toBe("fee");
  });

  it("names the first check a draft fails", () => {
    expect(
      problemOf("model.json", (domain, header, body) => {
        domain["salt"] = ONE;
        header["feeMode"] = 1;
        body["kind"] = 2;
      })
    ).toBe("salt");
    expect(
      problemOf("model.json", (_d, header) => {
        header["feeMode"] = 1;
        header["expiresAt"] = String(NOW);
      })
    ).toBe("header");
  });

  it("holds the primary type to the file's form, its body aside", () => {
    const typed = drafted("model.json");
    const file = read(text("model.json"));
    for (const primaryType of [PROVIDER_REGISTER.primaryType, "Drafted"]) {
      expect(exportDraftProblem(file, { ...typed, primaryType }, LIMITS)).toBe(
        "body"
      );
    }
    const grant = drafted("grant-form-1.json");
    expect(
      exportDraftProblem(
        read(text("grant-form-1.json")),
        { ...grant, primaryType: SERVING_GRANT_OWN.primaryType },
        LIMITS
      )
    ).toBe("body");
  });

  it("holds the salt to the network the file names", () => {
    const own = read(text("grant-form-2.json"));
    expect(
      exportDraftProblem(
        { ...own, network: ONE },
        drafted("grant-form-2.json"),
        LIMITS
      )
    ).toBe("salt");
  });
});
