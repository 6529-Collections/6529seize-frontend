import { fireEvent, render, screen } from "@testing-library/react";
import { AirdropReservations } from "@/components/drop-forge/launch/useAirdropReservations";
import type { AirdropReservationView } from "@/components/drop-forge/launch/airdrop-reservation";
import { DropForgeSubscriptionAirdropSections } from "@/components/drop-forge/launch/view/airdrop-sections";
import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";

let mockReceiptStatus: "success" | undefined;
jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useWaitForTransactionReceipt: () => ({
    data: mockReceiptStatus ? { status: mockReceiptStatus } : undefined,
  }),
}));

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

it("shows one status for claim 594 from the saved wallet hash to verified", () => {
  mockReceiptStatus = undefined;
  const write = jest.fn();
  const { rerender } = render(renderPhase1([], write));
  // The legacy completion toggle remains available without a reservation.
  expect(screen.getByRole("checkbox")).toBeChecked();
  rerender(renderPhase1([{ ...reserved, localHash: hash }], write));
  expect(screen.getByText("Sent")).toBeVisible();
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

  mockReceiptStatus = "success";
  rerender(
    renderPhase1([{ ...reserved, hash, state: State.Submitted }], write)
  );
  expect(screen.getByText("On-chain · verifying")).toBeVisible();
  expect(screen.queryByText("Sent")).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();

  rerender(
    renderPhase1([{ ...reserved, hash, state: State.Confirmed }], write)
  );
  expect(screen.getByText("Transaction verified")).toBeVisible();
  expect(screen.queryByText("Transaction recovery")).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(airdrop).toBeDisabled();
});
