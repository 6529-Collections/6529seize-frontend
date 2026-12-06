import { BaseError, ContractFunctionRevertedError, encodeErrorResult, UserRejectedRequestError } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { packageRegistryAbi, streamAbi } from "@/lib/stream/abis";
import { assertSignedBy, CreateRunError, isContractRefusal, sendWithKeptSignature } from "@/lib/stream/createErrors";
import { streamErrorName } from "@/lib/stream/errorNames";
import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";

jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => ({}),
  getStreamLogClient: () => ({}),
  STREAM_CHAIN: { id: 11_155_111 },
}));

function revertOf(data: `0x${string}`): BaseError {
  const cause = new ContractFunctionRevertedError({ abi: packageRegistryAbi, data, functionName: "acceptPackage" });
  return new BaseError("reverted", { cause });
}

describe("isContractRefusal", () => {
  it("is true for a revert and for a named on-chain failure", () => {
    const data = encodeErrorResult({ abi: packageRegistryAbi, errorName: "MoveNonceUsed", args: [1n, 2n] } as never);
    expect(isContractRefusal(revertOf(data))).toBe(true);
    expect(isContractRefusal(new StreamTxError("InvalidSignature", `0x${"11".repeat(32)}`))).toBe(true);
  });

  it("is false for a wallet rejection, a chain switch or a transport failure", () => {
    expect(isContractRefusal(new StreamTxError("rejected"))).toBe(false);
    expect(isContractRefusal(new StreamTxError("chain"))).toBe(false);
    expect(isContractRefusal(new StreamTxError("failed"))).toBe(false);
    expect(isContractRefusal(new BaseError("user rejected", { cause: new UserRejectedRequestError(new Error("no")) }))).toBe(false);
    expect(isContractRefusal(new Error("network down"))).toBe(false);
  });
});

describe("sendWithKeptSignature", () => {
  it("drops the signature when the contract refuses it", async () => {
    const drop = jest.fn();
    await expect(sendWithKeptSignature(() => Promise.reject(new StreamTxError("InvalidSignature")), drop)).rejects.toThrow();
    expect(drop).toHaveBeenCalledTimes(1);
  });

  it("keeps it after a rejection and on success", async () => {
    const drop = jest.fn();
    await expect(sendWithKeptSignature(() => Promise.reject(new StreamTxError("rejected")), drop)).rejects.toThrow();
    await expect(sendWithKeptSignature(() => Promise.resolve(7), drop)).resolves.toBe(7);
    expect(drop).not.toHaveBeenCalled();
  });
});

describe("assertSignedBy", () => {
  const signer = privateKeyToAccount(`0x${"42".repeat(32)}`);
  const typedData = {
    domain: { name: "test", version: "1", chainId: 11_155_111 },
    types: { Thing: [{ name: "value", type: "uint256" }] },
    primaryType: "Thing",
    message: { value: 1n },
  } as const;

  it("accepts the run's own signature and refuses another account's", async () => {
    const signature = await signer.signTypedData(typedData);
    await expect(assertSignedBy({ ...typedData, signature } as never, signer.address)).resolves.toBeUndefined();
    const other = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5";
    await expect(assertSignedBy({ ...typedData, signature } as never, other)).rejects.toThrow(CreateRunError);
  });
});

describe("streamErrorName", () => {
  it("names an error raised by another contract than the one called", () => {
    const data = encodeErrorResult({ abi: streamAbi, errorName: "ContentAlreadyMinted", args: [`0x${"ab".repeat(32)}`, 3n] } as never);
    expect(streamErrorName(data)).toBe("ContentAlreadyMinted");
  });

  it("answers null for unknown or empty data", () => {
    expect(streamErrorName("0x12345678")).toBeNull();
    expect(streamErrorName(undefined)).toBeNull();
  });
});
