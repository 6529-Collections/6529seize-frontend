/**
 * @jest-environment node
 */
import { BaseError, ContractFunctionRevertedError, encodeErrorResult, type Hex } from "viem";

import { runStepList } from "@/components/stream-sepolia/runStepList";
import { packageRegistryAbi } from "@/lib/stream/abis";
import { CreateRunError } from "@/lib/stream/createErrors";

function refusal(): BaseError {
  const data = encodeErrorResult({ abi: packageRegistryAbi, errorName: "PackageExists", args: [`0x${"11".repeat(32)}` as Hex] } as never);
  return new BaseError("reverted", { cause: new ContractFunctionRevertedError({ abi: packageRegistryAbi, data, functionName: "registerPackage" }) });
}

interface TestStep {
  readonly id: string;
  readonly group?: string;
  readonly fail?: unknown;
}

async function run(steps: TestStep[], done: string[] = []) {
  const ran: string[] = [];
  const result = await runStepList(steps, {
    isDone: (step) => done.includes(step.id),
    run: async (step) => {
      ran.push(step.id);
      if (step.fail) throw step.fail;
      return true;
    },
    onDone: () => undefined,
    onFail: () => undefined,
  });
  return { ran, result };
}

const pkg = (failOn: Record<string, unknown> = {}): TestStep[] => [
  { id: "package" },
  ...["0", "1", "2"].flatMap((n) =>
    ["start", "edition", "facts"].map((what) => ({ id: `${what}-${n}`, group: `work-${n}`, fail: failOn[`${what}-${n}`] }))
  ),
];

describe("runStepList", () => {
  it("runs every step in order and skips those already done", async () => {
    const { ran, result } = await run(pkg(), ["package", "start-0"]);
    expect(result.status).toBe("finished");
    expect(ran).toEqual(["edition-0", "facts-0", "start-1", "edition-1", "facts-1", "start-2", "edition-2", "facts-2"]);
  });

  it("a contract's refusal in one work leaves the rest of that work waiting and goes on with the others", async () => {
    const { ran, result } = await run(pkg({ "start-1": refusal() }));
    expect(ran).toEqual(["package", "start-0", "edition-0", "facts-0", "start-1", "start-2", "edition-2", "facts-2"]);
    expect(result).toMatchObject({ status: "partial", step: { id: "start-1" } });
  });

  it("a named refusal before sending (contentMinted) is particular to that work too", async () => {
    const { ran, result } = await run(pkg({ "edition-0": new CreateRunError("contentMinted", "minted") }));
    expect(ran).toContain("start-2");
    expect(result).toMatchObject({ status: "partial", step: { id: "edition-0" } });
  });

  it.each([
    ["a wallet rejection", new CreateRunError("rejected", "rejected")],
    ["the wrong network", new CreateRunError("chain", "chain")],
    ["a send that never reached a contract", new Error("fetch failed")],
  ])("%s stops the whole run, in a group too", async (_label, error) => {
    const { ran, result } = await run(pkg({ "start-1": error }));
    expect(ran).toEqual(["package", "start-0", "edition-0", "facts-0", "start-1"]);
    expect(result).toMatchObject({ status: "stopped", step: { id: "start-1" } });
  });

  it("a failure outside any group stops the run", async () => {
    const { ran, result } = await run([{ id: "package", fail: refusal() }, ...pkg().slice(1)]);
    expect(ran).toEqual(["package"]);
    expect(result).toMatchObject({ status: "stopped", step: { id: "package" } });
  });
});
