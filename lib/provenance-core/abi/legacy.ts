// Copied from 6529-Collections/6529-provenance-app src/abi/legacy.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
// The parts of the ABI that earlier test builds encode differently from the pinned build, picked
// by the registry's runtime code hash (`sealedBy` and the code hashes in src/config/builds.ts, read
// by `releaseHasSealedBy` in src/registry.ts). `legacyGetReleaseAbi` and `legacyReleaseEventsAbi`
// cover test builds 1 and 2, which have no `sealedBy` and an older `SuccessorDeclared`.
// `legacyIndexEventsAbi` covers test builds 1 to 3, which emit the owner and publisher log indexes
// as uint32 (v1.0.0-beta.1 emits them as uint256). `legacyErrorsAbi` covers v1.0.0-beta.1 and the
// test builds, whose `InvalidEffectiveAt` carries no value. The fragments are copied from those
// builds' generated ABI snapshots.

export const legacyGetReleaseAbi = [
  {"inputs":[{"internalType":"uint32","name":"releaseId","type":"uint32"}],"name":"getRelease","outputs":[{"components":[{"internalType":"uint32","name":"releaseId","type":"uint32"},{"internalType":"bool","name":"isSealed","type":"bool"},{"internalType":"uint40","name":"openedAt","type":"uint40"},{"internalType":"uint40","name":"sealedAt","type":"uint40"},{"internalType":"uint32","name":"firstSequence","type":"uint32"},{"internalType":"uint32","name":"recordCount","type":"uint32"},{"internalType":"address","name":"openedBy","type":"address"},{"internalType":"bytes","name":"manifestCid","type":"bytes"},{"components":[{"internalType":"uint16","name":"algorithm","type":"uint16"},{"internalType":"bytes32","name":"digest","type":"bytes32"},{"internalType":"bytes32","name":"canonicalizationId","type":"bytes32"}],"internalType":"struct IProvenanceRegistry.HashRef","name":"manifestHash","type":"tuple"},{"internalType":"bytes","name":"rootCid","type":"bytes"},{"internalType":"bytes32","name":"arweaveId","type":"bytes32"},{"internalType":"bytes20","name":"sourceCommit","type":"bytes20"},{"internalType":"string","name":"label","type":"string"}],"internalType":"struct IProvenanceRegistry.Release","name":"release","type":"tuple"}],"signature":"getRelease(uint32)","stateMutability":"view","type":"function"},
] as const;

export const legacyReleaseEventsAbi = [
  {"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint32","name":"releaseId","type":"uint32"},{"indexed":false,"internalType":"uint32","name":"recordCount","type":"uint32"},{"indexed":false,"internalType":"uint40","name":"sealedAt","type":"uint40"}],"name":"ReleaseSealed","signature":"ReleaseSealed(uint32,uint32,uint40)","type":"event"},
  {"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"successor","type":"address"}],"name":"SuccessorDeclared","signature":"SuccessorDeclared(address)","type":"event"},
] as const;

// The two log events as test builds 1 to 3 emit them.
export const legacyIndexEventsAbi = [
  {"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"previousOwner","type":"address"},{"indexed":true,"internalType":"address","name":"newOwner","type":"address"},{"indexed":false,"internalType":"uint32","name":"ownerIndex","type":"uint32"},{"indexed":false,"internalType":"uint40","name":"since","type":"uint40"}],"name":"OwnerChanged","signature":"OwnerChanged(address,address,uint32,uint40)","type":"event"},
  {"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"publisher","type":"address"},{"indexed":false,"internalType":"bool","name":"authorized","type":"bool"},{"indexed":false,"internalType":"uint32","name":"changeIndex","type":"uint32"},{"indexed":false,"internalType":"uint40","name":"changedAt","type":"uint40"}],"name":"PublisherSet","signature":"PublisherSet(address,bool,uint32,uint40)","type":"event"},
] as const;

// The errors v1.0.0-beta.1 and the test builds revert with under another selector than the pinned
// build's: InvalidEffectiveAt() is 0xb9fb57e8, where v1.0.0-beta.2 and later revert with
// InvalidEffectiveAt(uint64), 0x8fa3c40b.
export const legacyErrorsAbi = [
  {"inputs":[],"name":"InvalidEffectiveAt","signature":"InvalidEffectiveAt()","type":"error"},
] as const;
