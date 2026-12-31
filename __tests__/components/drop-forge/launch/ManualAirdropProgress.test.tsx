import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WaitForTransactionReceiptTimeoutError } from "viem";
import { AirdropReservations } from "@/components/drop-forge/launch/useAirdropReservations";
import type { AirdropReservationView } from "@/components/drop-forge/launch/airdrop-reservation";
import { DropForgeSubscriptionAirdropSections } from "@/components/drop-forge/launch/view/airdrop-sections";
import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";

const mockWaitForReceipt = jest.fn();
jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  usePublicClient: () => ({ waitForTransactionReceipt: mockWaitForReceipt }),
}));

beforeEach(() => mockWaitForReceipt.mockReset());

const hash = `0x${"ab".repeat(32)}` as const;
const recipients = Array.from({ length: 15 }, (_, i) => ({
  wallet: `0x${(i + 1).toString(16).padStart(40, "0")}`,
  amount: 1,
}));
const reserved = {
  id: "claim-594-phase1",
  owned: true,
  batches: [{ action: "PHASE1_AIRDROP", recipients }],
  state: State.Reserved,
};

function renderPhase1(
  rows: AirdropReservationView[],
  runAirdropWrite: () => void,
  activeReservations: readonly string[] = []
) {
  return (
    <AirdropReservations.Provider
      value={{ rows, chainId: 1, recover: jest.fn(), activeReservations }}
    >
      <DropForgeSubscriptionAirdropSections
        sections={[
          {
            phaseKey: "phase1",
            title: "Phase 1 Subscription Airdrops",
            airdropCount: 15,
            addresses: 15,
            totalAirdrops: 15,
            airdropEntries: recipients,
            loading: false,
            error: null,
          },
        ]}
        isInitialized
        claimWritePending={false}
        runAirdropWrite={runAirdropWrite}
        mintingClaimActionsByName={{
          PHASE1_AIRDROP: { action: "PHASE1_AIRDROP", completed: true },
        }}
        mintingClaimActionPending={null}
        onMintingClaimActionToggle={jest.fn()}
      />
    </AirdropReservations.Provider>
  );
}

it("keeps hash recovery hidden for the batch currently awaiting a signature", () => {
  const write = jest.fn();
  const { rerender } = render(renderPhase1([reserved], write, [reserved.id]));
  expect(screen.getByText("Awaiting wallet")).toBeVisible();
  expect(screen.queryByLabelText("Transaction hash")).toBeNull();
  expect(screen.queryByText("Transaction recovery")).toBeNull();
  expect(
    screen.getByRole("button", { name: /airdrop subscriptions/i })
  ).toBeDisabled();

  // An unrelated wallet request must not hide this row's missing-hash recovery.
  rerender(renderPhase1([reserved], write, ["another-batch"]));
  expect(
    screen.getByRole("button", { name: "Register transaction" })
  ).toBeVisible();
});

it("shows one status for claim 594 from the saved wallet hash to verified", async () => {
  const receipt = Promise.withResolvers<{ status: "success" }>();
  mockWaitForReceipt.mockReturnValueOnce(receipt.promise);
  const write = jest.fn();
  const { rerender } = render(renderPhase1([], write));
  // The legacy completion toggle remains available without a reservation.
  expect(screen.getByRole("checkbox")).toBeChecked();
  rerender(renderPhase1([{ ...reserved, localHash: hash }], write));
  expect(screen.getByText("Submitted")).toBeVisible();
  expect(screen.getByRole("link", { name: /view tx/i })).toHaveAttribute(
    "href",
    `https://etherscan.io/tx/${hash}`
  );
  expect(screen.queryByRole("checkbox")).toBeNull();
  const recovery = screen.getByText("Transaction recovery").closest("details");
  expect(recovery).not.toBeNull();
  expect(recovery).not.toHaveAttribute("open");
  const airdrop = screen.getByRole("button", {
    name: /airdrop subscriptions/i,
  });
  expect(airdrop).toBeDisabled();
  fireEvent.click(airdrop);
  expect(write).not.toHaveBeenCalled();

  rerender(
    renderPhase1([{ ...reserved, hash, state: State.Submitted }], write)
  );
  receipt.resolve({ status: "success" });
  expect(await screen.findByText("On-chain · verifying")).toBeVisible();
  expect(screen.queryByText("Submitted")).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();

  rerender(
    renderPhase1([{ ...reserved, hash, state: State.Confirmed }], write)
  );
  expect(screen.getByText("Transaction verified")).toBeVisible();
  expect(screen.queryByText("Transaction recovery")).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(airdrop).toBeDisabled();
});

it.each([
  {
    label: "Transaction reverted",
    receipt: () => Promise.resolve({ status: "reverted" }),
  },
  {
    label: "Needs review",
    receipt: () => Promise.reject(new Error("RPC unavailable")),
  },
])(
  "shows $label without enabling a duplicate send",
  async ({ label, receipt }) => {
    mockWaitForReceipt.mockImplementationOnce(receipt);
    render(
      renderPhase1([{ ...reserved, hash, state: State.Submitted }], jest.fn())
    );

    expect(await screen.findByText(label)).toBeVisible();
    expect(screen.queryByText("Submitted")).toBeNull();
    expect(screen.getByText("Transaction recovery")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /airdrop subscriptions/i })
    ).toBeDisabled();
  }
);

it.each([
  {
    label: "Submitted",
    error: new WaitForTransactionReceiptTimeoutError({ hash }),
  },
  { label: "Needs review", error: new Error("RPC unavailable") },
])("rechecks the receipt after showing $label", async ({ label, error }) => {
  jest.useFakeTimers();
  try {
    mockWaitForReceipt
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ status: "success" });
    const write = jest.fn();
    const { rerender } = render(
      renderPhase1([{ ...reserved, hash, state: State.Submitted }], write)
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });

    expect(screen.getByText(label)).toBeVisible();
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: /airdrop subscriptions/i })
    ).toBeDisabled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(await screen.findByText("On-chain · verifying")).toBeVisible();
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(2);

    rerender(
      renderPhase1([{ ...reserved, hash, state: State.Confirmed }], write)
    );
    expect(screen.getByText("Transaction verified")).toBeVisible();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

it("flags a repeatedly missing receipt for review and keeps checking", async () => {
  jest.useFakeTimers();
  try {
    const timeout = new WaitForTransactionReceiptTimeoutError({ hash });
    const queryClient = new QueryClient();
    mockWaitForReceipt
      .mockRejectedValueOnce(timeout)
      .mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce({ status: "success" })
      .mockRejectedValueOnce(timeout);
    const phase = renderPhase1(
      [{ ...reserved, hash, state: State.Submitted }],
      jest.fn()
    );
    render(
      <QueryClientProvider client={queryClient}>{phase}</QueryClientProvider>
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText("Submitted")).toBeVisible();
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(await screen.findByText("Needs review")).toBeVisible();
    expect(screen.getByText("Transaction recovery")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /airdrop subscriptions/i })
    ).toBeDisabled();
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(2);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(await screen.findByText("On-chain · verifying")).toBeVisible();
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(3);

    await act(async () => {
      await queryClient.invalidateQueries();
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText("On-chain · verifying")).toBeVisible();
    expect(mockWaitForReceipt).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});

it("preserves replacement input and focus when Launch registers the local hash", () => {
  const receipt = Promise.withResolvers();
  mockWaitForReceipt.mockReturnValueOnce(receipt.promise);
  const write = jest.fn();
  const { rerender } = render(
    renderPhase1([{ ...reserved, localHash: hash }], write)
  );
  const details = screen.getByText("Transaction recovery").closest("details");
  expect(details).not.toBeNull();
  if (details) details.open = true;
  const field = screen.getByLabelText("Transaction hash");
  field.focus();
  fireEvent.change(field, { target: { value: "0x12" } });

  rerender(
    renderPhase1([{ ...reserved, hash, state: State.Submitted }], write)
  );

  expect(screen.getByLabelText("Transaction hash")).toBe(field);
  expect(field).toHaveFocus();
  expect(field).toHaveValue("0x12");
});
