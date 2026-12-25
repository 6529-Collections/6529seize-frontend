import { encodeFunctionData, keccak256, toHex, type Abi, type Address, type ContractFunctionArgs, type ContractFunctionName, type Hex } from "viem";

/** A write the Stream pages send: checked against its ABI where it is built. */
export interface StreamTxRequest {
  readonly address: Address;
  readonly abi: Abi;
  readonly functionName: string;
  readonly args?: readonly unknown[] | undefined;
  readonly value?: bigint | undefined;
  /** False skips the sender's own simulation: only for a transaction that stores pieces of files and nothing else. */
  readonly simulate?: boolean | undefined;
}

/** The same call, whether issued alone or as part of an atomic batch. */
export function callDigest(target: Address, value: bigint, data: Hex): Hex {
  return keccak256(toHex([target.toLowerCase(), value, keccak256(data)].join(":")));
}

export function requestDigest(request: StreamTxRequest): Hex {
  const data = encodeFunctionData({ abi: request.abi, functionName: request.functionName, args: request.args ?? [] });
  return callDigest(request.address, request.value ?? 0n, data);
}

type WriteMutability = "nonpayable" | "payable";

/**
 * Builds a write request from a generated `as const` ABI. The function name and
 * the arguments are type-checked against that ABI, so a swapped or missing
 * argument fails to compile; the result is the plain shape the senders take.
 */
export function streamTx<
  const TAbi extends Abi,
  TName extends ContractFunctionName<TAbi, WriteMutability>,
>(request: {
  readonly address: Address;
  readonly abi: TAbi;
  readonly functionName: TName;
  readonly args: ContractFunctionArgs<TAbi, WriteMutability, TName>;
  readonly value?: bigint | undefined;
}): StreamTxRequest {
  return request as unknown as StreamTxRequest;
}
