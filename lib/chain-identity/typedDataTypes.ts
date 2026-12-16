/**
 * The EIP-712 types of the operations this site signs, pinned here from the
 * chain's schema registry (chain-tx `schema.rs`, P40, P61 1.14 to 1.16 and
 * P65) so the digest a wallet or session key signs never depends on types
 * the gateway sends. A draft whose txId is not the digest under these types
 * is refused. The operations of the family files (lib/chain/codec/families)
 * are pinned in those files and read in here. An operation pinned both
 * there and here keeps the pins here.
 */

import { FAMILY_BODIES, FAMILY_NESTED } from "@/lib/chain/codec/families";

type Field = readonly [name: string, type: string];

// Rule version 7's bodies; an optional field is pinned as its inner type, as
// the registry names it (`Ty::eip712_name`).
const GROUP_REF = "GroupRef";
const HUB_GROUPS: readonly Field[] = [
  ["readGroup", GROUP_REF],
  ["postGroup", GROUP_REF],
  ["adminGroup", GROUP_REF],
];
const DECISION_GROUPS: readonly Field[] = [
  ["submitGroup", GROUP_REF],
  ["voteGroup", GROUP_REF],
];
const GROUP_DEFINITION: readonly Field[] = [
  ["defHash", "bytes32"],
  ["predicateMode", "uint8"],
  ["clauses", "Clause[]"],
  ["includes", "Member[]"],
  ["excludes", "Member[]"],
];

const WAVES_BODIES: Readonly<Record<string, readonly Field[]>> = {
  GroupCreate: [
    ["controller", "bytes32"],
    ["visibility", "uint8"],
    ...GROUP_DEFINITION,
  ],
  GroupReplace: [
    ["groupId", "bytes32"],
    ["expectedVersion", "uint32"],
    ["newController", "bytes32"],
    ...GROUP_DEFINITION,
  ],
  RoleGrant: [
    ["scopeId", "bytes32"],
    ["role", "uint8"],
    ["member", "bytes32"],
    ["expiresAt", "uint64"],
    ["expectedVersion", "uint32"],
  ],
  RoleRevoke: [
    ["scopeId", "bytes32"],
    ["role", "uint8"],
    ["member", "bytes32"],
    ["expectedVersion", "uint32"],
  ],
  WaveCreate: [
    ["waveType", "uint8"],
    ["controller", "bytes32"],
    ...HUB_GROUPS,
    ["metadataCid", "bytes"],
  ],
  WavePolicyReplace: [
    ["waveId", "bytes32"],
    ["expectedVersion", "uint32"],
    ["decisionId", "bytes32"],
    ["expectedConfigVersion", "uint32"],
    ["newController", "bytes32"],
    ...HUB_GROUPS,
    ...DECISION_GROUPS,
    ["metadataCid", "bytes"],
    ["decision", "DecisionConfig"],
  ],
  WaveClose: [
    ["waveId", "bytes32"],
    ["expectedVersion", "uint32"],
    ["disposition", "uint8"],
  ],
  ModerationDecide: [
    ["waveId", "bytes32"],
    ["policyVersion", "uint32"],
    ["action", "uint8"],
    ["subjects", "SubjectRef[]"],
    ["reasonHash", "bytes32"],
    ["until", "uint64"],
  ],
  WavePauseSet: [
    ["decisionId", "bytes32"],
    ["expectedConfigVersion", "uint32"],
    ["pauseId", "uint32"],
    ["expectedPauseVersion", "uint32"],
    ["start", "uint64"],
    ["end", "uint64"],
    ["reason", "uint16"],
  ],
  WavePauseRemove: [
    ["decisionId", "bytes32"],
    ["pauseId", "uint32"],
    ["expectedPauseVersion", "uint32"],
  ],
  DecisionOpen: [
    ["decisionId", "bytes32"],
    ["expectedConfigVersion", "uint32"],
    ["workCreditAU", "uint128"],
    ["workFundTokens", "uint128"],
  ],
  SubmissionCreate: [
    ["decisionId", "bytes32"],
    ["expectedConfigVersion", "uint32"],
    ["manifestHash", "bytes32"],
    ["contentCid", "bytes"],
  ],
  SubmissionWithdraw: [
    ["entryId", "bytes32"],
    ["expectedVersion", "uint32"],
  ],
  // Rule version 17 (P61 "Submission edits"): withdrawal's fields, then
  // the new content's as SUBMISSION_CREATE has them.
  SubmissionEdit: [
    ["entryId", "bytes32"],
    ["expectedVersion", "uint32"],
    ["manifestHash", "bytes32"],
    ["contentCid", "bytes"],
  ],
  VoteSet: [
    ["decisionId", "bytes32"],
    ["expectedConfigVersion", "uint32"],
    ["entryId", "bytes32"],
    ["amount", "int64"],
    ["priorVoteVersion", "uint64"],
    ["budgetScope", "uint8"],
  ],
  PollCreate: [
    ["waveId", "bytes32"],
    ["optionsHash", "bytes32"],
    ["optionCount", "uint8"],
    ["maxChoices", "uint8"],
    ["closeTime", "uint64"],
    ["minTdh", "uint64"],
    ["onlyPosters", "bool"],
    ["snapshotDay", "uint32"],
  ],
  PollBallotSet: [
    ["pollId", "bytes32"],
    ["selection", "uint32"],
    ["priorVersion", "uint32"],
    ["wallet", "address"],
  ],
  SettlementRequest: [
    ["decisionId", "bytes32"],
    ["occurrence", "uint32"],
    ["maxEntries", "uint16"],
  ],
  DecisionCreate: [
    ["waveId", "bytes32"],
    ["expectedVersion", "uint32"],
    ...DECISION_GROUPS,
    ["metadataCid", "bytes"],
    ["decision", "DecisionConfig"],
  ],
  DecisionArchive: [
    ["decisionId", "bytes32"],
    ["expectedConfigVersion", "uint32"],
    ["disposition", "uint8"],
  ],
};

const WAVES_NESTED: Readonly<Record<string, readonly Field[]>> = {
  GroupRef: [
    ["groupId", "bytes32"],
    ["version", "uint32"],
  ],
  Member: [
    ["kind", "uint8"],
    ["value", "bytes32"],
  ],
  Clause: [
    ["metric", "uint8"],
    ["category", "bytes32"],
    ["rater", "bytes32"],
    ["min", "int64"],
    ["max", "int64"],
  ],
  SubjectRef: [
    ["subjectId", "bytes32"],
    ["version", "uint32"],
  ],
  DecisionConfig: [
    ["kind", "uint8"],
    ["creditSource", "uint8"],
    ["creditParam", "bytes32"],
    ["creditor", "bytes32"],
    ["creditScope", "uint8"],
    ["creditMode", "uint8"],
    ["minVote", "int64"],
    ["maxVote", "int64"],
    ["perEntryCap", "uint64"],
    ["participationStart", "uint64"],
    ["participationEnd", "uint64"],
    ["votingStart", "uint64"],
    ["votingEnd", "uint64"],
    ["firstResult", "uint64"],
    ["gaps", "uint64[]"],
    ["rolling", "bool"],
    ["scheduleEnd", "uint64"],
    ["timeLock", "uint64"],
    ["winnersPerResult", "uint8"],
    ["maxEntriesPerAuthor", "uint8"],
    ["outcomeTemplateHash", "bytes32"],
    ["ballots", "uint8"],
    ["threshold", "int64"],
    ["holdMs", "uint64"],
    ["maxWinners", "uint32"],
  ],
};

const TX_HEADER: readonly Field[] = [
  ["ruleVersion", "uint32"],
  ["principal", "bytes32"],
  ["keyType", "uint8"],
  ["keyId", "bytes32"],
  ["authRef", "bytes32"],
  ["nonceLane", "uint32"],
  ["nonce", "uint64"],
  ["notBefore", "uint64"],
  ["expiresAt", "uint64"],
  ["ethRefNumber", "uint64"],
  ["ethRefHash", "bytes32"],
  ["feeMode", "uint8"],
  ["sponsorRef", "bytes32"],
  ["maxFee", "uint128"],
  ["maxWork", "uint64"],
  ["tipPerRU", "uint128"],
];

const DELEGATION_KEY: readonly Field[] = [
  ["collection", "address"],
  ["delegate", "address"],
  ["useCase", "uint16"],
  ["allTokens", "uint8"],
  ["tokenId", "bytes32"],
];

/** Each operation's body; nested structs are listed in NESTED. */
const BODIES: Readonly<Record<string, readonly Field[]>> = {
  ...FAMILY_BODIES,
  IdentityCreate: [
    ["legacyId", "bytes16"],
    ["handle", "string"],
    ["profileDocCid", "bytes"],
  ],
  ProfileReplace: [
    ["expectedVersion", "uint32"],
    ["docCid", "bytes"],
  ],
  HandleClaim: [
    ["handle", "string"],
    ["expectedCurrent", "string"],
  ],
  RatingSet: [
    ["matter", "uint8"],
    ["targetKind", "uint8"],
    ["target", "bytes32"],
    ["category", "bytes32"],
    ["categoryName", "string"],
    ["value", "int64"],
    ["priorVersion", "uint64"],
  ],
  CapabilityGrant: [
    ["granteeKind", "uint8"],
    ["grantee", "bytes32"],
    ["granteeKeyType", "uint8"],
    ["granteePublicKey", "bytes"],
    ["ops", "uint16[]"],
    ["flags", "uint16"],
    ["scopes", "Scope[]"],
    ["budgets", "BudgetLimit[]"],
    ["notBefore", "uint64"],
    ["expiresAt", "uint64"],
    ["acceptMode", "uint8"],
  ],
  CapabilityRevoke: [
    ["grantId", "bytes32"],
    ["expectedVersion", "uint32"],
    ["p2pSeqCutoff", "uint64"],
  ],
  IdentityJoin: [["wallet", "address"]],
  IdentityRemove: [["wallet", "address"]],
  // Signed as kind 4 for an identity's waiting change of control, and as
  // kinds 1 and 2 for a wallet's own waiting change.
  PolicyCancel: [
    ["kind", "uint8"],
    ["proposalId", "bytes32"],
  ],
  DelegationSet: [...DELEGATION_KEY, ["expiry", "uint64"]],
  DelegationRevoke: [
    ["scope", "uint8"],
    ["holder", "bytes32"],
    ...DELEGATION_KEY,
  ],
  BalanceTransfer: [
    ["assetId", "bytes32"],
    ["amount", "uint128"],
    ["recipientKind", "uint8"],
    ["recipient", "bytes32"],
    ["memo", "bytes32"],
  ],
  // P61 1.10: an address claims the transfers held for it (Transactions).
  PendingClaim: [["pendingIds", "bytes32[]"]],
  // Rule version 7 (P61 1.15 and 1.16): groups, waves, decisions, entries,
  // votes and polls (lib/chain-waves); and rule version 17's entry edit.
  ...WAVES_BODIES,
  // Rule version 10 (P65, proxy TDH): a grant and its end (lib/chain-ptdh).
  PtdhGrant: [
    ["scope", "GrantScope"],
    ["endDay", "uint32"],
    ["grantees", "PtdhGrantee[]"],
    ["amounts", "uint64[]"],
  ],
  PtdhRevoke: [["grantIds", "bytes32[]"]],
  // The Transactions page's other screens (lib/chain-transactions): a
  // handle given up, statements, a wallet leaving, merges, delegation
  // managers, a nonce skip, and a proxy TDH grant's end and ratings.
  HandleRelease: [["expectedCurrent", "string"]],
  ProfileStatementSet: [
    ["slot", "uint8"],
    ["expectedVersion", "uint32"],
    ["type", "uint16"],
    ["contentHash", "bytes32"],
  ],
  ProfileStatementRemove: [
    ["slot", "uint8"],
    ["expectedVersion", "uint32"],
  ],
  IdentityExit: [["from", "bytes32"]],
  IdentityMerge: [
    ["from", "bytes32"],
    ["keepHandle", "uint8"],
    ["maxUnits", "uint16"],
  ],
  IdentityMergeStep: [
    ["into", "bytes32"],
    ["maxUnits", "uint16"],
  ],
  DelegationManagerSet: [
    ["scope", "uint8"],
    ["holder", "bytes32"],
    ...DELEGATION_KEY,
    ["expiry", "uint64"],
  ],
  DelegationManagerRevoke: [
    ["scope", "uint8"],
    ["holder", "bytes32"],
    ...DELEGATION_KEY,
  ],
  DelegationRenounce: [
    ["scope", "uint8"],
    ["holder", "bytes32"],
    ...DELEGATION_KEY,
  ],
  NonceSkip: [
    ["keyId", "bytes32"],
    ["lane", "uint32"],
    ["newNext", "uint64"],
  ],
  PtdhEndSet: [
    ["grantId", "bytes32"],
    ["endDay", "uint32"],
  ],
  PtdhRate: [
    ["matter", "uint8"],
    ["targetKind", "uint8"],
    ["target", "bytes32"],
    ["category", "bytes32"],
    ["categoryName", "string"],
    ["value", "int64"],
    ["priorVersion", "uint64"],
    ["grantId", "bytes32"],
  ],
};

const NESTED: Readonly<Record<string, readonly Field[]>> = {
  ...FAMILY_NESTED,
  Scope: [
    ["objectKind", "uint16"],
    ["objectId", "bytes32"],
  ],
  BudgetLimit: [
    ["kind", "uint8"],
    ["assetId", "bytes32"],
    ["limit", "uint128"],
  ],
  ...WAVES_NESTED,
  GrantScope: [
    ["flags", "uint8"],
    ["categories", "bytes32[]"],
    ["repWaves", "bytes32[]"],
    ["waves", "bytes32[]"],
    ["decisions", "bytes32[]"],
  ],
  PtdhGrantee: [
    ["kind", "uint8"],
    ["id", "bytes32"],
  ],
};

export type PinnedTypes = Record<string, { name: string; type: string }[]>;

const members = (fields: readonly Field[]) =>
  fields.map(([name, type]) => ({ name, type }));

/**
 * A field's type without its array marks: the struct it names, if any.
 * The marks come off one at a time, so no pattern repeats a repeat.
 */
function baseOf(type: string): string {
  let base = type;
  while (/\[\d*\]$/.test(base)) {
    base = base.slice(0, base.lastIndexOf("["));
  }
  return base;
}

/** EIP-712's own types, which no nested struct's name may take. */
const ATOMIC = /^(address|bool|string|bytes\d*|u?int\d*)$/;

/**
 * A nested struct's pinned fields: those in NESTED, or else, for
 * `<Op>Body`, operation `<Op>`'s own body, which a proposal carries as its
 * action (PROPOSAL_CREATE 2's `action`, chain-tx proposal_actions.rs).
 */
function nestedFields(name: string): readonly Field[] | undefined {
  if (ATOMIC.test(name)) {
    return undefined;
  }
  if (Object.hasOwn(NESTED, name)) {
    return NESTED[name];
  }
  const op = name.endsWith("Body") ? name.slice(0, -"Body".length) : "";
  return Object.hasOwn(BODIES, op) ? BODIES[op] : undefined;
}

/**
 * The pinned types for `primaryType`, or null for one this site doesn't
 * sign: its header and body, and every nested struct the body uses,
 * however deep, in the order first named: the body's, field by field,
 * then theirs, level by level. The shared wallet vectors pin that order
 * for the body's own structs.
 */
export function pinnedTypes(primaryType: string): PinnedTypes | null {
  const body = Object.hasOwn(BODIES, primaryType)
    ? BODIES[primaryType]
    : undefined;
  if (body === undefined) {
    return null;
  }
  const types: PinnedTypes = {
    [primaryType]: members([
      ["header", "TxHeader"],
      ["body", `${primaryType}Body`],
    ]),
    TxHeader: members(TX_HEADER),
    [`${primaryType}Body`]: members(body),
  };
  const pending = body.map(([, type]) => baseOf(type));
  for (let name = pending.shift(); name !== undefined; name = pending.shift()) {
    const nested = Object.hasOwn(types, name) ? undefined : nestedFields(name);
    if (nested !== undefined) {
      types[name] = members(nested);
      pending.push(...nested.map(([, type]) => baseOf(type)));
    }
  }
  return types;
}
