/**
 * @jest-environment node
 */
import type { PublicClient } from "viem";
import { registryPins } from "@/lib/provenance-core/config/registries";
import {
  buildGovernanceSafeTxs,
  checkBeforeSigning,
  decodeGovernanceSafeTx,
  type GovernanceCheck,
  type GovernanceSafeTx,
} from "@/lib/provenance-core/governance";
import { errorText, signingProblems } from "@/lib/provenance-governance/checks";

// The Museum's Sepolia test registry: the chain below answers as Sepolia.
const pin = registryPins.find((p) => p.chainId === 11155111)!;
const [freeze] = buildGovernanceSafeTxs(pin, [{ kind: "freeze" }], 19n);
const [accept] = buildGovernanceSafeTxs(
  pin,
  [{ kind: "acceptOwnership" }],
  19n
);

/** A check that passes, as checkBeforeSigning reports it for `g`. */
function passing(g: GovernanceSafeTx): GovernanceCheck {
  const decoded = decodeGovernanceSafeTx(pin, g.tx);
  return {
    checked: {
      pin,
      signer: "0x56ec02E81f5Cd36E49cA5382A5f55a00A4906F94",
      safeTx: g,
      safeTxHash: g.hash,
    },
    chainId: pin.chainId,
    block: 100n,
    decoded,
    risk: decoded.some((c) => c.risk === "high") ? "high" : "normal",
    knownBuild: true,
    safeVersion: "1.4.1",
    ownerIsPinnedSafe: true,
    signerIsSafeOwner: true,
    safeNonce: 19n,
    nonce: "current",
    pendingOwnerIsSafe: false,
    problems: [],
  };
}
const ok = passing(freeze!);

describe("signingProblems", () => {
  it("passes a current, owned, signed SafeTx", () => {
    expect(signingProblems(ok, pin, freeze!)).toEqual([]);
  });

  it("names every failed check", () => {
    const check: GovernanceCheck = {
      ...ok,
      knownBuild: false,
      safeVersion: "1.1.1",
      ownerIsPinnedSafe: false,
      signerIsSafeOwner: false,
      nonce: "used",
      safeNonce: 21n,
      problems: ["build", "version", "owner", "signer", "nonce"],
    };
    expect(signingProblems(check, pin, freeze!)).toEqual([
      { key: "provenance.governance.sign.problem.build" },
      {
        key: "provenance.governance.sign.problem.safeVersion",
        version: "1.1.1",
      },
      { key: "provenance.governance.sign.problem.owner" },
      { key: "provenance.governance.sign.problem.signer" },
      {
        key: "provenance.governance.sign.problem.nonce",
        nonce: "19",
        current: "21",
      },
    ]);
  });

  it("names a Safe whose version could not be read", () => {
    expect(
      signingProblems(
        { ...ok, safeVersion: undefined, problems: ["version"] },
        pin,
        freeze!
      )
    ).toEqual([
      { key: "provenance.governance.sign.problem.safeVersionUnreadable" },
    ]);
  });

  it("checks the pending owner, not the owner, for acceptOwnership", () => {
    const accepting = passing(accept!);
    expect(
      signingProblems(
        { ...accepting, ownerIsPinnedSafe: false, problems: ["pending"] },
        pin,
        accept!
      )
    ).toEqual([{ key: "provenance.governance.sign.problem.pendingOwner" }]);
    expect(
      signingProblems(
        { ...accepting, ownerIsPinnedSafe: false, pendingOwnerIsSafe: true },
        pin,
        accept!
      )
    ).toEqual([]);
  });

  it("decides from the decoded calldata, not the actions listed with the SafeTx", () => {
    // The calldata accepts ownership; the listed actions say freeze and normal risk.
    const listed: GovernanceSafeTx = {
      ...accept!,
      actions: freeze!.actions,
      risk: "normal",
    };
    const check: GovernanceCheck = {
      ...passing(accept!),
      ownerIsPinnedSafe: false,
      problems: ["calls", "risk", "pending"],
    };
    expect(signingProblems(check, pin, listed)).toEqual([
      { key: "provenance.governance.sign.problem.calls" },
      { key: "provenance.governance.sign.problem.risk" },
      { key: "provenance.governance.sign.problem.pendingOwner" },
    ]);
  });

  it("names a hash that is not the SafeTx's hash", () => {
    const g: GovernanceSafeTx = { ...freeze!, hash: accept!.hash };
    expect(signingProblems({ ...ok, problems: ["hash"] }, pin, g)).toEqual([
      { key: "provenance.governance.sign.problem.hash" },
    ]);
  });

  it("keeps the package's words for a broken SafeTx schema rule", () => {
    const g: GovernanceSafeTx = {
      ...freeze!,
      tx: { ...freeze!.tx, value: 1n },
    };
    const problems = signingProblems(
      { ...ok, problems: ["value", "hash"] },
      pin,
      g
    );
    expect(problems[0]).toEqual({
      key: "provenance.governance.sign.problem.rule",
      detail: "value is not 0",
    });
    expect(problems.at(-1)).toEqual({
      key: "provenance.governance.sign.problem.hash",
    });
  });

  it("shows a problem it does not name in the package's own words", () => {
    expect(
      signingProblems(
        { ...ok, problems: ["A rule from a newer package."] },
        pin,
        freeze!
      )
    ).toEqual([
      {
        key: "provenance.governance.sign.problem.rule",
        detail: "A rule from a newer package.",
      },
    ]);
  });

  it("keeps a problem it does not name wherever the package lists it", () => {
    const problems = signingProblems(
      {
        ...ok,
        ownerIsPinnedSafe: false,
        problems: [
          "A rule from a newer package.",
          "The registry's owner is not the pinned Safe.",
        ],
      },
      pin,
      freeze!
    );
    expect(problems).toContainEqual({
      key: "provenance.governance.sign.problem.rule",
      detail: "A rule from a newer package.",
    });
    expect(problems).toContainEqual({
      key: "provenance.governance.sign.problem.owner",
    });
  });
});

// The vendored checkBeforeSigning, run on a chain where every check fails. Each problem it lists
// must have its own name here, so no problem falls through to the package's words.
describe("signingProblems against checkBeforeSigning", () => {
  const OTHER = "0x000000000000000000000000000000000000bEEF";
  const failingChain = {
    getChainId: async () => 11155111,
    getBlockNumber: async () => 100n,
    // Code of no known build.
    getCode: async () => "0x6002",
    readContract: async ({ functionName }: { functionName: string }) => {
      switch (functionName) {
        case "owner":
        case "pendingOwner":
          return OTHER;
        case "getOwners":
          return [OTHER];
        case "nonce":
          return 21n;
        case "VERSION":
          return "1.1.1";
        default:
          throw new Error(functionName);
      }
    },
  } as unknown as PublicClient;

  it("names every problem for listed calls, risk and hash that differ from the SafeTx", async () => {
    const [registration] = buildGovernanceSafeTxs(
      pin,
      [{ kind: "registerRecordType", literal: "TYPE_A" }],
      19n
    );
    const g: GovernanceSafeTx = {
      ...freeze!,
      actions: registration!.actions,
      risk: "normal",
      hash: registration!.hash,
    };
    const check = await checkBeforeSigning(failingChain, pin, OTHER, g);
    const problems = signingProblems(check, pin, g);
    expect(problems.map((p) => p.key)).toEqual([
      "provenance.governance.sign.problem.calls",
      "provenance.governance.sign.problem.risk",
      "provenance.governance.sign.problem.hash",
      "provenance.governance.sign.problem.build",
      "provenance.governance.sign.problem.safeVersion",
      "provenance.governance.sign.problem.owner",
      "provenance.governance.sign.problem.nonce",
    ]);
    expect(problems).toHaveLength(check.problems.length);
  });

  it("names the pending owner, the signer and the SafeTx rules", async () => {
    const g: GovernanceSafeTx = {
      ...accept!,
      tx: { ...accept!.tx, value: 1n },
    };
    const check = await checkBeforeSigning(
      failingChain,
      pin,
      "0x56ec02E81f5Cd36E49cA5382A5f55a00A4906F94",
      g
    );
    const problems = signingProblems(check, pin, g);
    expect(problems.map((p) => p.key)).toEqual([
      "provenance.governance.sign.problem.rule",
      "provenance.governance.sign.problem.hash",
      "provenance.governance.sign.problem.build",
      "provenance.governance.sign.problem.safeVersion",
      "provenance.governance.sign.problem.pendingOwner",
      "provenance.governance.sign.problem.signer",
      "provenance.governance.sign.problem.nonce",
    ]);
    expect(problems[0]).toEqual({
      key: "provenance.governance.sign.problem.rule",
      detail: check.problems[0],
    });
    expect(problems).toHaveLength(check.problems.length);
  });
});

describe("errorText", () => {
  it("prefers viem's details, then its short message", () => {
    expect(errorText({ details: "d", shortMessage: "s", message: "m" })).toBe(
      "d"
    );
    expect(errorText({ shortMessage: "s", message: "m" })).toBe("s");
    expect(errorText(new Error("m"))).toBe("m");
    expect(errorText("plain")).toBe("plain");
  });
});
