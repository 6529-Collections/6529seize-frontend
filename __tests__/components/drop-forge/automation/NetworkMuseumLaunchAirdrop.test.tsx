import { DropForgePhase0AirdropsSection } from "@/components/drop-forge/launch/view/airdrop-sections";
import { ApiMemesAirdropPolicy } from "@/generated/models/ApiMemesAirdropPolicy";
import { getDropForgeManualAction } from "@/services/api/drop-forge-api";
import { fireEvent, render, screen } from "@testing-library/react";

const allocation = {
  wallet: "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c",
  amount: 1,
};

function openPhase0(
  policy: ApiMemesAirdropPolicy,
  completed = false,
  receiptConfirmed = false
) {
  const runAirdropWrite = jest.fn();
  render(
    <DropForgePhase0AirdropsSection
      visible
      airdropPolicy={policy}
      museumAirdrop={allocation}
      museumAirdropConfirmed={receiptConfirmed}
      phase0AirdropsError={null}
      phase0AirdropsLoading={false}
      isInitialized
      claimWritePending={false}
      artistAirdropSummary={{ addresses: 2, totalAirdrops: 20 }}
      teamAirdropSummary={{ addresses: 1, totalAirdrops: 50 }}
      artistAirdrops={[]}
      teamAirdrops={[]}
      runAirdropWrite={runAirdropWrite}
      mintingClaimActionsByName={
        policy === ApiMemesAirdropPolicy.NetworkMuseum
          ? {
              NETWORK_MUSEUM_AIRDROP: {
                action: "NETWORK_MUSEUM_AIRDROP",
                completed,
              },
            }
          : {}
      }
      mintingClaimActionPending={null}
      onMintingClaimActionToggle={jest.fn()}
    />
  );
  return runAirdropWrite;
}

it("sends a single independent Museum copy with a named manual category", () => {
  const write = openPhase0(ApiMemesAirdropPolicy.NetworkMuseum);
  expect(screen.getByText("Airdrop Policy: Network Museum")).toBeVisible();
  expect(screen.getByText(allocation.wallet)).toHaveClass("tw-break-all");
  expect(
    screen.queryByRole("button", { name: /airdrop team/i })
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Airdrop Network Museum ×1" })
  );
  expect(write).toHaveBeenCalledWith({
    entries: [allocation],
    actionLabel: "Airdrop Network Museum",
    mintingClaimAction: "NETWORK_MUSEUM_AIRDROP",
  });
  expect(getDropForgeManualAction("NETWORK_MUSEUM_AIRDROP")).toBe(
    "NETWORK_MUSEUM_AIRDROP"
  );
});

it("keeps the Team action on an Epoch 1 claim", () => {
  openPhase0(ApiMemesAirdropPolicy.Epoch1);
  expect(screen.getByText("Airdrop Policy: Epoch 1")).toBeVisible();
  expect(screen.getByRole("button", { name: /airdrop team/i })).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: /airdrop network museum/i })
  ).not.toBeInTheDocument();
});

it("disables the Museum send after completion", () => {
  const write = openPhase0(ApiMemesAirdropPolicy.NetworkMuseum, true);
  const button = screen.getByRole("button", {
    name: "Airdrop Network Museum ×1",
  });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(write).not.toHaveBeenCalled();
});

it("shows a verified manual send without offering to undo the receipt", () => {
  openPhase0(ApiMemesAirdropPolicy.NetworkMuseum, false, true);
  expect(screen.getByText("Completed manually")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Airdrop Network Museum ×1" })
  ).toBeDisabled();
  expect(
    screen.queryByLabelText("Network Museum completed")
  ).not.toBeInTheDocument();
});
