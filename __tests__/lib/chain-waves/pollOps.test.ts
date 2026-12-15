import { bytesToString, keccak256, type Hex } from "viem";
import type { OperationSchema } from "@/lib/chain/codec/ops";
import { taggedHash } from "@/lib/chain/codec/ids";
import { bool, bytes32, struct, u32, u64, u8 } from "@/lib/chain/codec/schema";
import { verifyDraft } from "@/lib/chain-identity/operation";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { DocClass, docCid, docCommitment } from "@/lib/chain-waves/docs";
import {
  createdPollId,
  pollCreate,
  pollDocument,
  pollMaxChoices,
} from "@/lib/chain-waves/pollOps";
import { draftOf, VOTER, WALLET } from "./wavesDraftFixture";

const WAVE: Hex = `0x${"a1".repeat(32)}`;
const AUTHOR: Hex = `0x${"aa".repeat(32)}`;
const OPTIONS_HASH: Hex = `0x${"0d".repeat(32)}`;
const NONCE_WORD: Hex = `0x${"5a".repeat(16)}${"00".repeat(16)}`;
const TX: Hex = `0x${"c3".repeat(32)}`;
const actor = { kind: "wallet", address: WALLET } as const;

const body = {
  waveId: `0x${"A1".repeat(32)}` as Hex,
  optionsHash: OPTIONS_HASH,
  optionCount: 3,
  maxChoices: 1,
  closeTime: 1_797_000_600_000,
  minTdh: 1n,
  onlyPosters: true,
  snapshotDay: 412,
};

describe("POLL_CREATE", () => {
  it("drafts the body with its 64-bit numbers as text, ids in lower case", () => {
    expect(pollCreate(VOTER, actor, body)).toEqual({
      primaryType: "PollCreate",
      request: {
        opType: "POLL_CREATE",
        principal: VOTER,
        keyType: 1,
        signer: WALLET.toLowerCase(),
        body: {
          waveId: WAVE,
          optionsHash: OPTIONS_HASH,
          optionCount: 3,
          maxChoices: 1,
          closeTime: "1797000600000",
          minTdh: "1",
          onlyPosters: true,
          snapshotDay: 412,
        },
      },
    });
  });

  it("names the body's fields as the pinned typed data does", () => {
    const request = pollCreate(VOTER, actor, body).request;
    expect(Object.keys(request.body as Record<string, unknown>)).toEqual(
      pinnedTypes("PollCreate")?.["PollCreateBody"]?.map((field) => field.name)
    );
  });

  it("drafts a body whose digest under the pinned types is the chain codec's txId", () => {
    const schema: OperationSchema = {
      opType: 0x0607,
      opVersion: 1,
      name: "POLL_CREATE" as OperationSchema["name"],
      primaryType: "PollCreate",
      body: struct("PollCreateBody", [
        ["waveId", bytes32],
        ["optionsHash", bytes32],
        ["optionCount", u8],
        ["maxChoices", u8],
        ["closeTime", u64],
        ["minTdh", u64],
        ["onlyPosters", bool],
        ["snapshotDay", u32],
      ]),
    };
    const operation = pollCreate(VOTER, actor, body);
    const draft = draftOf(
      schema,
      {},
      {
        waveId: WAVE,
        optionsHash: OPTIONS_HASH,
        optionCount: 3,
        maxChoices: 1,
        closeTime: 1_797_000_600_000n,
        minTdh: 1n,
        onlyPosters: true,
        snapshotDay: 412,
      },
      operation.request.body as Record<string, unknown>
    );
    expect(() =>
      verifyDraft(draft, operation.request, operation.primaryType)
    ).not.toThrow();
  });

  it("makes the poll ObjectId(txId, 0, POLL)", () => {
    expect(createdPollId(TX)).toBe(
      taggedHash("6529.ObjectId.v1", [
        { bytes32: TX },
        { uint: 0, bits: 32 },
        { uint: 0x060b, bits: 16 },
      ])
    );
  });

  it("lets a ballot pick every choice of a poll that takes many, else one", () => {
    expect(pollMaxChoices(5, true)).toBe(5);
    expect(pollMaxChoices(5, false)).toBe(1);
  });
});

describe("the poll document", () => {
  const document = () =>
    pollDocument({
      nonceWord: NONCE_WORD,
      waveId: `0x${"A1".repeat(32)}` as Hex,
      author: `0x${"AA".repeat(32)}` as Hex,
      question: "Which one?",
      options: ["Red", "Blue", "Green"],
      multichoice: false,
      anonymous: true,
      createdAt: 1_764_000_000_000,
    });

  it("holds the fields 6529.io's mirror checks, in lower case", () => {
    expect(JSON.parse(bytesToString(document().bytes))).toEqual({
      v: 1,
      kind: "poll",
      nonce: NONCE_WORD.slice(0, 34),
      wave: WAVE,
      author: AUTHOR,
      question: "Which one?",
      options: ["Red", "Blue", "Green"],
      multichoice: false,
      anonymous: true,
      created_at: 1_764_000_000_000,
    });
  });

  it("commits to its bytes under docClass 11 with the nonce it carries", () => {
    const made = document();
    expect(DocClass.POLL).toBe(11);
    expect(made.optionsHash).toBe(docCommitment(11, NONCE_WORD, made.bytes));
    expect(made.optionsHash).toBe(
      taggedHash("6529.OffchainDoc.v1", [
        { uint: 11, bits: 8 },
        { bytes32: NONCE_WORD },
        { bytes32: keccak256(made.bytes) },
      ])
    );
    expect(made.cid).toBe(docCid(made.bytes));
  });

  it("commits to the nonce the document keeps, whatever the word's low half", () => {
    const made = pollDocument({
      nonceWord: `0x${"5a".repeat(16)}${"ff".repeat(16)}`,
      waveId: `0x${"A1".repeat(32)}` as Hex,
      author: `0x${"AA".repeat(32)}` as Hex,
      question: "Which one?",
      options: ["Red", "Blue", "Green"],
      multichoice: false,
      anonymous: true,
      createdAt: 1_764_000_000_000,
    });
    expect(made).toEqual(document());
  });

  it("matches the bytes, CID and commitment 6529.io's mirror computes for the same poll", () => {
    // Computed apart from this code: canonical JSON and a newline, sha2-256
    // for the CID, keccak256 over the OffchainDoc tag, uint256 class 11,
    // the nonce word and keccak256 of the bytes.
    const made = document();
    expect(bytesToString(made.bytes)).toBe(
      '{"anonymous":true,"author":"0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","created_at":1764000000000,"kind":"poll","multichoice":false,"nonce":"0x5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a","options":["Red","Blue","Green"],"question":"Which one?","v":1,"wave":"0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1"}\n'
    );
    expect(made.cid).toBe(
      "0x01551220c9b6ae894cd0f306dc2171648ce64f403bf62217773267ebef81dcef93d1c47f"
    );
    expect(made.optionsHash).toBe(
      "0x0d1356fe15197c401c8999e021a92b243d4ea1290acd28e8003136fbd0d76b1b"
    );
  });
});
