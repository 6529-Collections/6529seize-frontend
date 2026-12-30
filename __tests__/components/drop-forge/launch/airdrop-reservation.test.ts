import {
  ApiDropForgeManualRequestOperationEnum as Op,
  type ApiDropForgeManualRequest,
} from "@/generated/models/ApiDropForgeManualRequest";
import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";
import type { ApiDropForgeManualResponse } from "@/generated/models/ApiDropForgeManualResponse";
import { createFakeLocks } from "@/__tests__/lib/e2ee/support/fakeLocks";
import {
  abandonReservedAirdrop,
  canDismissReservation,
  rememberReplacement,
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
  const send = jest.fn(
    async (
      _request: ApiDropForgeManualRequest
    ): Promise<ApiDropForgeManualResponse> => ({
      lease_id: "artist",
      reservations: [row],
    })
  );
  const write = jest.fn(async () => hash);
  return {
    batch,
    send,
    write,
    onReserved: jest.fn(),
    refresh: jest.fn(),
    current: () => true,
    unavailable: "unavailable",
    lockName: "drop-forge:airdrop-wallet:1:0xabc:595",
    reserved: "reserved",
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
  expect(first.onReserved).toHaveBeenCalledWith(row.id);
  expect(first.onReserved.mock.invocationCallOrder[0]).toBeLessThan(
    first.refresh.mock.invocationCallOrder[0]!
  );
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
  expect(canDismissReservation(row.id)).toBe(false);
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
  expect(canDismissReservation(row.id)).toBe(false);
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

it.each([
  {
    status: 409,
    code: "AIRDROP_TRANSACTION_NOT_VISIBLE",
    message: "Waiting for transaction",
  },
  {
    status: 400,
    code: undefined,
    message:
      "Manual transaction is not yet available; retain its hash and retry",
  },
])(
  "replays claim 594 through seven publication misses with API $status",
  async (waiting) => {
    const phase1 = {
      action: "PHASE1_AIRDROP",
      recipients: Array.from({ length: 15 }, (_, i) => ({
        wallet: `0x${(i + 1).toString(16).padStart(40, "0")}`,
        amount: 1,
      })),
    };
    const reserved = { ...row, id: "claim-594-phase1", batches: [phase1] };
    const submitted = { ...reserved, state: State.Submitted, hash };
    const confirmed = { ...reserved, state: State.Confirmed, hash };
    const storageKey = "drop-forge:airdrop:claim-594-phase1";
    const waitingError = Object.assign(new Error(waiting.message), {
      status: waiting.status,
      response: { body: { code: waiting.code } },
    });
    const first = setup();
    first.send
      .mockResolvedValueOnce({
        lease_id: reserved.id,
        reservations: [reserved],
      })
      .mockRejectedValueOnce(waitingError);
    await sendReservedAirdrop({ ...first, batch: phase1 });
    expect(first.write).toHaveBeenCalledTimes(1);
    expect(first.onUnrecorded).not.toHaveBeenCalled();
    expect(canDismissReservation(reserved.id)).toBe(false);
    expect(localStorage.getItem(storageKey)).toBe(hash);

    await jest.isolateModulesAsync(async () => {
      const { recoverAirdrops: recoverAfterReload } =
        await import("@/components/drop-forge/launch/airdrop-reservation");
      const reload = setup();
      for (let count = 0; count < 6; count++) {
        reload.send
          .mockResolvedValueOnce({ lease_id: null, reservations: [reserved] })
          .mockRejectedValueOnce(waitingError);
        await expect(
          recoverAfterReload(reload.send, "needs review")
        ).resolves.toEqual([{ ...reserved, localHash: hash }]);
        expect(localStorage.getItem(storageKey)).toBe(hash);
      }
      reload.send
        .mockResolvedValueOnce({ lease_id: null, reservations: [reserved] })
        .mockResolvedValueOnce({ lease_id: null, reservations: [submitted] })
        .mockResolvedValueOnce({ lease_id: null, reservations: [confirmed] });
      await expect(
        recoverAfterReload(reload.send, "needs review")
      ).resolves.toEqual([submitted]);
      expect(localStorage.getItem(storageKey)).toBeNull();
      await expect(
        recoverAfterReload(reload.send, "needs review")
      ).resolves.toEqual([confirmed]);
      expect(reload.write).not.toHaveBeenCalled();
      expect(
        reload.send.mock.calls.every(
          ([request]) => request.operation !== Op.ReserveAirdrop
        )
      ).toBe(true);
    });
  }
);

it("keeps a genuine registration conflict visible and retains the hash", async () => {
  const rejected = { ...row, id: "different-hash" };
  const request = setup();
  request.send
    .mockResolvedValueOnce({ lease_id: rejected.id, reservations: [rejected] })
    .mockRejectedValueOnce(
      Object.assign(
        new Error("A different transaction is already registered"),
        { status: 409 }
      )
    );
  await sendReservedAirdrop(request);
  expect(request.onUnrecorded).toHaveBeenCalledWith(hash);
  expect(canDismissReservation(rejected.id)).toBe(false);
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
    { ...first, localHash: hash, error: "retry" },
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

it("keeps an open prompt reserved and releases after a definite rejection", async () => {
  const request = setup();
  const id = "open-prompt";
  request.send.mockResolvedValueOnce({ lease_id: id, reservations: [] });
  request.write.mockImplementationOnce(async () => {
    expect(canDismissReservation(id)).toBe(false);
    throw Object.assign(new Error("Rejected"), { code: 4001 });
  });
  await expect(sendReservedAirdrop(request)).rejects.toThrow("Rejected");
  expect(canDismissReservation(id)).toBe(true);
});

describe("releasing an unsigned reservation", () => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "locks");
  const id = "release-prompt";

  function installLocks(locks?: LockManager) {
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: locks,
    });
  }

  afterEach(() => {
    if (descriptor) Object.defineProperty(navigator, "locks", descriptor);
    else Reflect.deleteProperty(navigator, "locks");
  });

  it("blocks release until the wallet prompt and backend rejection have settled", async () => {
    const locks = createFakeLocks();
    installLocks(locks);
    const first = setup();
    const second = { ...setup(), id };
    const otherClaim = { ...setup(), lockName: first.lockName + "-other" };
    const { promise: reservation, resolve: finishReserve } =
      Promise.withResolvers<Awaited<ReturnType<typeof first.send>>>();
    const { promise: walletOpened, resolve: openWallet } =
      Promise.withResolvers<void>();
    const { promise: wallet, reject: rejectWallet } =
      Promise.withResolvers<typeof hash>();
    first.send.mockReturnValueOnce(reservation);
    first.write.mockImplementationOnce(() => {
      openWallet();
      return wallet;
    });
    const { promise: rejectionStarted, resolve: startRejection } =
      Promise.withResolvers<void>();
    const { promise: rejection, reject: failRejection } =
      Promise.withResolvers<Awaited<ReturnType<typeof first.send>>>();
    first.send.mockImplementationOnce(() => {
      startRejection();
      return rejection;
    });
    const walletError = Object.assign(new Error("Rejected"), { code: 4001 });
    const write = sendReservedAirdrop(first);
    const outcome = expect(write).rejects.toBe(walletError);

    try {
      expect(locks.isHeld(first.lockName)).toBe(true);
      await expect(abandonReservedAirdrop(second)).rejects.toThrow("reserved");
      finishReserve({ lease_id: id, reservations: [] });
      await walletOpened;

      await expect(abandonReservedAirdrop(second)).rejects.toThrow("reserved");
      expect(second.send).not.toHaveBeenCalled();
      await sendReservedAirdrop(otherClaim);
      expect(otherClaim.write).toHaveBeenCalledTimes(1);

      rejectWallet(walletError);
      await rejectionStarted;
      // Give Web Locks a turn to release any lock whose callback already ended.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      expect(locks.isHeld("drop-forge:airdrop-evidence:" + id)).toBe(true);
      await expect(abandonReservedAirdrop(second)).rejects.toThrow("reserved");
    } finally {
      finishReserve({ lease_id: id, reservations: [] });
      rejectWallet(walletError);
      failRejection(new Error("release request failed"));
      await outcome;
    }

    expect(localStorage.getItem("drop-forge:airdrop-prompt:" + id)).toBeNull();
    expect(localStorage.getItem("drop-forge:airdrop:" + id)).toBeNull();
    await abandonReservedAirdrop(second);
    expect(second.send).toHaveBeenCalledWith({
      operation: Op.AbandonAirdrop,
      lease_id: id,
    });
  });

  it("preserves the evidence lock error if rejecting the unused reservation fails", async () => {
    const locks = createFakeLocks();
    installLocks(locks);
    const request = setup();
    const id = "unavailable-evidence-lock";
    const lockError = new Error("Browser lock unavailable");
    const requestLock = locks.request;
    const lockRequest = jest
      .spyOn(locks, "request")
      .mockImplementationOnce(requestLock)
      .mockRejectedValueOnce(lockError);
    request.send
      .mockResolvedValueOnce({ lease_id: id, reservations: [] })
      .mockRejectedValueOnce(new Error("API unavailable"));

    try {
      await expect(sendReservedAirdrop(request)).rejects.toBe(lockError);
      expect(request.write).not.toHaveBeenCalled();
      expect(request.send).toHaveBeenLastCalledWith({
        operation: Op.RejectAirdrop,
        lease_id: id,
      });
      expect(
        localStorage.getItem("drop-forge:airdrop-prompt:" + id)
      ).toBeNull();
      expect(localStorage.getItem("drop-forge:airdrop:" + id)).toBeNull();
    } finally {
      lockRequest.mockRestore();
    }
  });

  it("allows explicit recovery when the tab closes before the safety marker is saved", async () => {
    installLocks(createFakeLocks());
    const interruptedId = "interrupted-before-wallet";
    localStorage.setItem("drop-forge:airdrop-prompt:" + interruptedId, "open");
    const request = { ...setup(), id: interruptedId };

    await abandonReservedAirdrop(request);

    expect(request.send).toHaveBeenCalledWith({
      operation: Op.AbandonAirdrop,
      lease_id: interruptedId,
    });
    expect(request.write).not.toHaveBeenCalled();
  });

  it("allows explicit recovery after a tab closes during the prompt and lets the backend decide whether to release", async () => {
    const locks = createFakeLocks();
    installLocks(locks);
    const interruptedId = "interrupted-wallet";
    const first = setup();
    const second = { ...setup(), id: interruptedId };
    first.send.mockResolvedValueOnce({
      lease_id: interruptedId,
      reservations: [],
    });
    const { promise: opened, resolve: walletOpened } =
      Promise.withResolvers<void>();
    const { promise: wallet } = Promise.withResolvers<typeof hash>();
    first.write.mockImplementationOnce(() => {
      walletOpened();
      return wallet;
    });
    const firstOutcome = expect(
      sendReservedAirdrop(first)
    ).rejects.toMatchObject({
      name: "AbortError",
    });
    await opened;

    // Model the browser discarding the original tab and both its locks.
    await locks.request(first.lockName, { steal: true }, () => undefined);
    await locks.request(
      "drop-forge:airdrop-evidence:" + interruptedId,
      { steal: true },
      () => undefined
    );
    await firstOutcome;

    second.send.mockRejectedValueOnce(new Error("Wallet activity changed"));
    await jest.isolateModulesAsync(async () => {
      const recovery =
        await import("@/components/drop-forge/launch/airdrop-reservation");
      expect(recovery.canDismissReservation(interruptedId)).toBe(true);
      await expect(recovery.abandonReservedAirdrop(second)).rejects.toThrow(
        "Wallet activity changed"
      );
      expect(recovery.canDismissReservation(interruptedId)).toBe(true);
      await recovery.abandonReservedAirdrop(second);
    });
    expect(second.send).toHaveBeenLastCalledWith({
      operation: Op.AbandonAirdrop,
      lease_id: interruptedId,
    });
    expect(
      localStorage.getItem("drop-forge:airdrop:" + interruptedId)
    ).toBeNull();
    expect(
      localStorage.getItem("drop-forge:airdrop-prompt:" + interruptedId)
    ).toBeNull();
    expect(first.send).toHaveBeenCalledTimes(1);
  });

  it("keeps a wallet response with unknown submission state reserved after reload", async () => {
    installLocks(createFakeLocks());
    const recoveryId = "wallet-rpc-error";
    const first = setup();
    const second = { ...setup(), id: recoveryId };
    first.send.mockResolvedValueOnce({
      lease_id: recoveryId,
      reservations: [],
    });
    first.write.mockRejectedValueOnce(new Error("RPC timeout"));
    await expect(sendReservedAirdrop(first)).rejects.toThrow("RPC timeout");

    await jest.isolateModulesAsync(async () => {
      const recovery =
        await import("@/components/drop-forge/launch/airdrop-reservation");
      expect(recovery.canDismissReservation(recoveryId)).toBe(false);
      await expect(recovery.abandonReservedAirdrop(second)).rejects.toThrow(
        "reserved"
      );
    });
    expect(second.send).not.toHaveBeenCalled();
  });

  it("keeps a locally saved transaction reserved after the browser lock is released", async () => {
    installLocks(createFakeLocks());
    const first = setup();
    const second = { ...setup(), id };
    first.send
      .mockResolvedValueOnce({ lease_id: id, reservations: [] })
      .mockRejectedValueOnce(new Error("offline"));
    await sendReservedAirdrop(first);

    await expect(abandonReservedAirdrop(second)).rejects.toThrow("reserved");
    expect(second.send).not.toHaveBeenCalled();

    second.send.mockResolvedValueOnce({
      lease_id: id,
      reservations: [{ ...row, id }],
    });
    await recoverAirdrops(second.send, "retry");
    expect(second.send).toHaveBeenLastCalledWith({
      operation: Op.RecordAirdrop,
      lease_id: id,
      hash,
    });
  });

  it.each([
    new Error("offline"),
    Object.assign(new Error("Waiting for transaction"), {
      status: 409,
      response: { body: { code: "AIRDROP_TRANSACTION_NOT_VISIBLE" } },
    }),
  ])(
    "keeps the recovery marker and shows the unsaved hash when registration reports %s",
    async (registrationError) => {
      const locks = createFakeLocks();
      installLocks(locks);
      const recoveryId = `storage-quota-${registrationError.message}`;
      const evidenceLock = "drop-forge:airdrop-evidence:" + recoveryId;
      const first = setup();
      const second = { ...setup(), id: recoveryId };
      const anotherBatch = { ...setup(), id: "independent-batch" };
      first.send
        .mockResolvedValueOnce({ lease_id: recoveryId, reservations: [] })
        .mockRejectedValueOnce(registrationError);
      const setItem = Storage.prototype.setItem;
      const set = jest
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(function (this: Storage, key, value) {
          if (value === hash)
            throw new DOMException("Storage full", "QuotaExceededError");
          setItem.call(this, key, value);
        });

      try {
        await sendReservedAirdrop(first);
        expect(first.onUnrecorded).toHaveBeenCalledWith(hash);
        expect(localStorage.getItem("drop-forge:airdrop:" + recoveryId)).toBe(
          "uncertain"
        );
        expect(
          localStorage.getItem("drop-forge:airdrop-prompt:" + recoveryId)
        ).toBeNull();
        await jest.isolateModulesAsync(async () => {
          const { abandonReservedAirdrop: abandonFromSecondTab } =
            await import("@/components/drop-forge/launch/airdrop-reservation");
          await expect(abandonFromSecondTab(second)).rejects.toThrow(
            "reserved"
          );
        });
        expect(second.send).not.toHaveBeenCalled();
        expect(locks.isHeld(evidenceLock)).toBe(true);
        await abandonReservedAirdrop(anotherBatch);
        expect(anotherBatch.send).toHaveBeenCalledWith({
          operation: Op.AbandonAirdrop,
          lease_id: anotherBatch.id,
        });

        first.send.mockResolvedValueOnce({
          lease_id: recoveryId,
          reservations: [
            { ...row, id: recoveryId, hash, state: State.Confirmed },
          ],
        });
        await recoverAirdrops(first.send, "retry");
        const acquiredAfterRecovery = jest.fn();
        await locks.request(
          evidenceLock,
          { signal: AbortSignal.timeout(1000) },
          acquiredAfterRecovery
        );
        expect(acquiredAfterRecovery).toHaveBeenCalledTimes(1);
      } finally {
        set.mockRestore();
      }
    }
  );

  it("keeps the original wallet error if browser storage cannot revoke the prompt", async () => {
    const locks = createFakeLocks();
    installLocks(locks);
    const recoveryId = "wallet-error-without-storage";
    const request = setup();
    request.send.mockResolvedValueOnce({
      lease_id: recoveryId,
      reservations: [],
    });
    const error = new Error("wallet disconnected while sending");
    const lockRequest = jest.spyOn(locks, "request");
    const removeItem = Storage.prototype.removeItem;
    const remove = jest
      .spyOn(Storage.prototype, "removeItem")
      .mockImplementation(function (this: Storage, key) {
        if (key === "drop-forge:airdrop-prompt:" + recoveryId)
          throw new DOMException("Storage unavailable", "SecurityError");
        removeItem.call(this, key);
      });
    request.write.mockImplementationOnce(async () => {
      lockRequest.mockRejectedValueOnce(new Error("browser lock unavailable"));
      throw error;
    });

    try {
      await expect(sendReservedAirdrop(request)).rejects.toBe(error);
      expect(lockRequest).toHaveBeenCalledTimes(2);
      expect(locks.isHeld("drop-forge:airdrop-evidence:" + recoveryId)).toBe(
        true
      );
    } finally {
      lockRequest.mockRestore();
      remove.mockRestore();
      request.send.mockResolvedValueOnce({
        lease_id: recoveryId,
        reservations: [
          { ...row, id: recoveryId, hash, state: State.Confirmed },
        ],
      });
      await recoverAirdrops(request.send, "retry");
    }
  });

  it("releases the unused server reservation if the browser cannot save a recovery marker", async () => {
    installLocks(createFakeLocks());
    const first = setup();
    const set = jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("Storage full", "QuotaExceededError");
      });

    try {
      await expect(sendReservedAirdrop(first)).rejects.toThrow("unavailable");
      expect(first.write).not.toHaveBeenCalled();
      expect(first.send).toHaveBeenLastCalledWith({
        operation: Op.RejectAirdrop,
        lease_id: row.id,
      });
    } finally {
      set.mockRestore();
    }
  });

  it("does not release a reservation when browser recovery storage cannot be read", async () => {
    installLocks(createFakeLocks());
    const second = { ...setup(), id: "unreadable-storage" };
    const get = jest
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new DOMException("Storage unavailable", "SecurityError");
      });

    try {
      await expect(abandonReservedAirdrop(second)).rejects.toThrow("reserved");
      expect(second.send).not.toHaveBeenCalled();
    } finally {
      get.mockRestore();
    }
  });

  it("requires browser coordination for explicit release while keeping wallet sends available", async () => {
    installLocks(undefined);
    const request = { ...setup(), id };
    await expect(abandonReservedAirdrop(request)).rejects.toThrow("reserved");
    expect(request.send).not.toHaveBeenCalled();

    await sendReservedAirdrop(request);
    expect(request.write).toHaveBeenCalledTimes(1);
  });
});

it("recovers a wallet replacement after reload for the submitting operator alone", async () => {
  const replacement = `0x${"56".repeat(32)}` as const;
  const submitted = { ...row, hash, state: State.Submitted };
  rememberReplacement(hash, replacement);
  const send = jest
    .fn()
    .mockResolvedValueOnce({ reservations: [{ ...submitted, owned: false }] })
    .mockResolvedValueOnce({ reservations: [submitted] })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ reservations: [submitted] })
    .mockResolvedValue({
      reservations: [{ ...submitted, replacement_hash: replacement }],
    });
  await recoverAirdrops(send, "retry");
  expect(send).toHaveBeenCalledTimes(1);
  await expect(recoverAirdrops(send, "retry")).resolves.toEqual([
    { ...submitted, error: "retry" },
  ]);
  const rows = await recoverAirdrops(send, "retry");
  expect(send).toHaveBeenLastCalledWith({
    operation: Op.RecoverAirdrop,
    lease_id: row.id,
    hash: replacement,
  });
  expect(rows[0]?.replacement_hash).toBe(replacement);
  expect(
    localStorage.getItem("drop-forge:airdrop:replacement:" + hash)
  ).toBeNull();
});
