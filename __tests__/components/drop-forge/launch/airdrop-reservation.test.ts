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
it("releases a definite wallet rejection, but keeps ambiguous submissions reserved", async () => {
  for (const error of [{ cause: { code: 4001 } }, new Error("RPC timeout")]) {
    const request = setup();
    request.write.mockRejectedValueOnce(error);
    await expect(sendReservedAirdrop(request)).rejects.toBe(error);
    expect(request.send).toHaveBeenCalledTimes(error instanceof Error ? 1 : 2);
    if (!(error instanceof Error))
      expect(request.send).toHaveBeenLastCalledWith({
        operation: Op.RejectAirdrop,
        lease_id: row.id,
      });
  }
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
  await recoverAirdrops(reload.send);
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
