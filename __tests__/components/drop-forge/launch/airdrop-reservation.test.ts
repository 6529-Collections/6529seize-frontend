import {
  ApiDropForgeManualRequestOperationEnum as Op,
  type ApiDropForgeManualRequest,
} from "@/generated/models/ApiDropForgeManualRequest";
import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";
import {
  findAirdropReservation,
  recoverAirdrops,
  sendReservedAirdrop,
} from "@/components/drop-forge/launch/airdrop-reservation";

const hash = `0x${"ab".repeat(32)}` as const;
const batch = {
  action: "ARTIST_AIRDROP",
  recipients: [{ wallet: "0xabc", amount: 2 }],
};
const row = {
  id: "artist",
  state: State.Reserved,
  owned: true,
  batches: [batch],
};
function setup() {
  const send = jest.fn(async (_request: ApiDropForgeManualRequest) => ({
    lease_id: "artist",
    reservations: [row],
  }));
  const write = jest.fn(async () => hash);
  return {
    batch,
    send,
    write,
    refresh: jest.fn(),
    current: () => true,
    unavailable: "unavailable",
    onUnrecorded: jest.fn(),
  };
}
it("never opens the second wallet when the server declines a competing request", async () => {
  const first = setup();
  const second = setup();
  second.send.mockRejectedValueOnce(new Error("reserved"));
  await Promise.all([
    sendReservedAirdrop(first),
    expect(sendReservedAirdrop(second)).rejects.toThrow("reserved"),
  ]);
  expect(first.send.mock.invocationCallOrder[0]).toBeLessThan(
    first.write.mock.invocationCallOrder[0]!
  );
  expect(first.send).toHaveBeenNthCalledWith(1, {
    operation: Op.ReserveAirdrop,
    batches: [batch],
  });
  expect(first.send).toHaveBeenNthCalledWith(2, {
    operation: Op.RecordAirdrop,
    lease_id: row.id,
    hash,
  });
  expect(second.write).not.toHaveBeenCalled();
});
it.each([
  { cause: { code: 4001 } },
  { name: "ConnectorNotConnectedError" },
  { name: "SwitchChainError" },
  { cause: { name: "ChainMismatchError" } },
  {
    name: "ContractFunctionExecutionError",
    cause: { name: "EstimateGasExecutionError" },
  },
  { cause: { name: "ContractFunctionRevertedError" } },
])("releases after a known failure before submission %j", async (error) => {
  const request = setup();
  request.write.mockRejectedValueOnce(error);
  await expect(sendReservedAirdrop(request)).rejects.toBe(error);
  expect(request.send).toHaveBeenLastCalledWith({
    operation: Op.RejectAirdrop,
    lease_id: row.id,
  });
});

it.each([
  new Error("RPC timeout"),
  { name: "ContractFunctionExecutionError", cause: new Error("offline") },
  { transactionHash: hash, cause: { code: 4001 } },
  { name: "SwitchChainError", cause: { hash } },
])("keeps uncertain submissions reserved %j", async (error) => {
  const request = setup();
  request.write.mockRejectedValueOnce(error);
  await expect(sendReservedAirdrop(request)).rejects.toBe(error);
  expect(request.send).toHaveBeenCalledTimes(1);
});

it("cancels before opening the wallet if the operator changed claims", async () => {
  const request = setup();
  await expect(
    sendReservedAirdrop({ ...request, current: () => false })
  ).rejects.toThrow("unavailable");
  expect(request.write).not.toHaveBeenCalled();
  expect(request.send).toHaveBeenLastCalledWith({
    operation: Op.RejectAirdrop,
    lease_id: row.id,
  });
});
it("replays the saved hash on reload without opening a second wallet prompt", async () => {
  const request = setup();
  request.send
    .mockResolvedValueOnce({ lease_id: row.id, reservations: [row] })
    .mockRejectedValueOnce(new Error("offline"));
  await sendReservedAirdrop(request);
  expect(request.onUnrecorded).toHaveBeenCalledWith(hash);
  const reload = setup();
  await recoverAirdrops(reload.send, "retry");
  expect(reload.send).toHaveBeenLastCalledWith({
    operation: Op.RecordAirdrop,
    lease_id: row.id,
    hash,
  });
  expect(reload.write).not.toHaveBeenCalled();
  expect(localStorage.getItem("drop-forge:airdrop:artist")).toBeNull();
});
it("keeps overlapping allocations distinct by category and recipient", () => {
  for (const state of [State.Reserved, State.Submitted, State.Confirmed]) {
    const reservations = [{ ...row, state }];
    expect(
      findAirdropReservation(reservations, batch.action, ["0xABC"])?.state
    ).toBe(state);
    expect(
      findAirdropReservation(reservations, batch.action, ["0xother"])
    ).toBeUndefined();
    expect(
      findAirdropReservation(reservations, "PHASE0_AIRDROP", ["0xabc"])
    ).toBeUndefined();
  }
});

it("keeps the failed batch reserved and recovers independent hashes on reload", async () => {
  const first = { ...row, id: "first" };
  const secondHash = `0x${"cd".repeat(32)}` as const;
  const second = {
    ...row,
    id: "second",
    batches: [{ ...batch, action: "TEAM_AIRDROP" }],
  };
  const done = {
    ...row,
    id: "done",
    owned: false,
    batches: [{ ...batch, action: "PHASE0_AIRDROP" }],
    state: State.Confirmed,
    hash: `0x${"ef".repeat(32)}`,
  };
  const submitted = { ...second, state: State.Submitted, hash: secondHash };
  localStorage.setItem("drop-forge:airdrop:first", hash);
  localStorage.setItem("drop-forge:airdrop:second", secondHash);
  const send = jest
    .fn()
    .mockResolvedValueOnce({ reservations: [first, second, done] })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ reservations: [first, submitted, done] });
  await expect(recoverAirdrops(send, "retry")).resolves.toEqual([
    { ...first, error: "retry" },
    submitted,
    done,
  ]);
  expect(send).toHaveBeenNthCalledWith(3, {
    operation: Op.RecordAirdrop,
    lease_id: second.id,
    hash: secondHash,
  });
  expect(localStorage.getItem("drop-forge:airdrop:first")).toBe(hash);
  expect(localStorage.getItem("drop-forge:airdrop:second")).toBeNull();
  const recovered = { ...first, state: State.Confirmed, hash };
  send
    .mockResolvedValueOnce({ reservations: [first, submitted, done] })
    .mockResolvedValueOnce({ reservations: [recovered, submitted, done] });
  await expect(recoverAirdrops(send, "retry")).resolves.toEqual([
    recovered,
    submitted,
    done,
  ]);
  expect(localStorage.getItem("drop-forge:airdrop:first")).toBeNull();
});
