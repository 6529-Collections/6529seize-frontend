import { AirdropReservations } from "@/components/drop-forge/launch/useAirdropReservations";
import {
  ApiDropForgeAirdropReservationStateEnum as State,
  type ApiDropForgeAirdropReservation as Reservation,
} from "@/generated/models/ApiDropForgeAirdropReservation";
import { useLaunchClaimModalActions } from "@/components/drop-forge/launch/useLaunchClaimModalActions";
import { useLaunchClaimState } from "@/components/drop-forge/launch/useLaunchClaimState";
import { DropForgePhase0AirdropsSection } from "@/components/drop-forge/launch/view/airdrop-sections";
import { ApiMemesAirdropPolicy } from "@/generated/models/ApiMemesAirdropPolicy";
import { getDropForgeManualAction } from "@/services/api/drop-forge-api";
import { upsertMemesMintingClaimAction } from "@/services/api/memes-minting-claims-api";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useWaitForTransactionReceipt: () => ({ data: undefined }),
}));

jest.mock("@/services/api/memes-minting-claims-api", () => ({
  upsertMemesMintingClaimAction: jest.fn(),
}));

const forgeMintingContract = "0x0000000000000000000000000000000000000529";
const saveAction = jest.mocked(upsertMemesMintingClaimAction);
const showErrorToast = jest.fn();

beforeEach(() => {
  showErrorToast.mockReset();
  saveAction.mockReset();
  saveAction.mockResolvedValue({
    contract: forgeMintingContract,
    claim_id: 42,
    actions: [{ action: "NETWORK_MUSEUM_AIRDROP", completed: true }],
  });
});

function useTestCompletionAction() {
  const state = useLaunchClaimState(42);
  const { handleMintingClaimActionToggle } = useLaunchClaimModalActions({
    claimId: 42,
    requestAuth: jest.fn(async () => ({ success: true })),
    setToast: jest.fn(),
    hasWallet: true,
    canAccessLaunchPage: true,
    isClaimsAdmin: true,
    isInitialized: true,
    manifoldClaim: null,
    claimWrite: { writeContract: jest.fn() },
    forgeMintingChain: { id: 1 },
    forgeMintingContract,
    mintingClaimActionsByName: {},
    mintingClaimActionPending: null,
    claimTxModalClosable: true,
    payArtistTxModalClosable: true,
    onChainClaimFetching: false,
    onChainClaimSpinnerVisible: false,
    setOnChainClaimSpinnerVisible: jest.fn(),
    showErrorToast,
    runConnectedAction: (action) => action(),
    executeManual: jest.fn(async () => undefined),
    state,
  });
  return { handleMintingClaimActionToggle, state };
}

const transactionHash = `0x${"12".repeat(32)}` as const;
const recordedTransactionHash = `0x${"34".repeat(32)}` as const;

const allocation = {
  wallet: "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c",
  amount: 1,
};

function openPhase0(
  policy: ApiMemesAirdropPolicy,
  completed = false,
  receiptConfirmed = false,
  recordedConfirmation:
    | "completedManually"
    | "needsReview"
    | "transactionVerified"
    | "reverted"
    | false = false,
  rows: Reservation[] = [],
  allocationMissing = false
) {
  const runAirdropWrite = jest.fn();
  const recover = jest.fn();
  function Phase0() {
    const { handleMintingClaimActionToggle, state } = useTestCompletionAction();
    const recordedHash =
      recordedConfirmation === "completedManually"
        ? transactionHash
        : recordedTransactionHash;
    return (
      <DropForgePhase0AirdropsSection
        visible
        airdropPolicy={policy}
        museumAirdrop={allocationMissing ? undefined : allocation}
        museumReceipt={
          receiptConfirmed ? { hash: transactionHash, chainId: 1 } : undefined
        }
        inlineStatuses={
          recordedConfirmation
            ? {
                museum: {
                  key: recordedConfirmation,
                  hash: recordedHash,
                  chainId: 1,
                },
                setup: undefined,
                artist: undefined,
                team: undefined,
                subscription: () => undefined,
              }
            : undefined
        }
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
                  completed:
                    state.mintingClaimActions?.actions.find(
                      ({ action }) => action === "NETWORK_MUSEUM_AIRDROP"
                    )?.completed ?? completed,
                },
              }
            : {}
        }
        mintingClaimActionPending={state.mintingClaimActionPending}
        onMintingClaimActionToggle={handleMintingClaimActionToggle}
      />
    );
  }
  render(
    <AirdropReservations.Provider value={{ rows, chainId: 1, recover }}>
      <Phase0 />
    </AirdropReservations.Provider>
  );
  return { runAirdropWrite, recover };
}

it("sends a single independent Museum copy with a named manual category", () => {
  const { runAirdropWrite: write } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum
  );
  expect(screen.getByText("Airdrop Policy: Network Museum")).toBeVisible();
  expect(screen.getByText(allocation.wallet)).toHaveClass("tw-break-all");
  expect(
    screen.queryByRole("button", { name: /airdrop to team/i })
  ).not.toBeInTheDocument();
  const museumButton = screen.getByRole("button", {
    name: "Airdrop Network Museum x1",
  });
  expect(museumButton).toHaveClass("tw-whitespace-nowrap");
  fireEvent.click(museumButton);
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
  expect(
    screen.getByRole("button", { name: /airdrop to team/i })
  ).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: /airdrop network museum/i })
  ).not.toBeInTheDocument();
});

it("disables the Museum send after completion", () => {
  const { runAirdropWrite: write } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    true
  );
  const button = screen.getByRole("button", {
    name: "Airdrop Network Museum x1",
  });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(write).not.toHaveBeenCalled();
});

it("restores the completion control after a verified receipt is persisted", async () => {
  const { runAirdropWrite } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    true
  );
  expect(
    screen.getByRole("link", {
      name: /^View Tx for transaction .* on Etherscan/,
    })
  ).toHaveAttribute("href", `https://etherscan.io/tx/${transactionHash}`);
  fireEvent.click(
    screen.getByRole("button", { name: "Save Network Museum completion" })
  );
  await waitFor(() => {
    expect(saveAction).toHaveBeenCalledWith(
      42,
      { action: "NETWORK_MUSEUM_AIRDROP", completed: true },
      forgeMintingContract
    );
  });
  expect(runAirdropWrite).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Airdrop Network Museum x1" })
  ).toBeDisabled();
  expect(
    await screen.findByLabelText("Network Museum completed")
  ).toBeInTheDocument();
});

it("can save a missing completion flag after reloading a verified plan", async () => {
  const { runAirdropWrite } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    false,
    "completedManually"
  );
  expect(
    screen.getByRole("button", { name: "Airdrop Network Museum x1" })
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Save Network Museum completion" })
  );
  await waitFor(() => {
    expect(saveAction).toHaveBeenCalledWith(
      42,
      { action: "NETWORK_MUSEUM_AIRDROP", completed: true },
      forgeMintingContract
    );
  });
  expect(runAirdropWrite).not.toHaveBeenCalled();
});

it("offers completion retry with a confirmed receipt after an earlier transfer reverted", async () => {
  saveAction.mockRejectedValueOnce(new Error("Service unavailable"));
  const { runAirdropWrite } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    true,
    "reverted"
  );
  expect(screen.getByText("Transaction verified")).toBeVisible();
  expect(
    screen.getByRole("link", { name: /^View Tx .* on Etherscan/ })
  ).toHaveAttribute("href", `https://etherscan.io/tx/${transactionHash}`);
  const save = screen.getByRole("button", {
    name: "Save Network Museum completion",
  });
  fireEvent.click(save);
  await waitFor(() => {
    expect(showErrorToast).toHaveBeenCalledWith(
      "Saving Network Museum completion failed. Service unavailable"
    );
    expect(save).toBeEnabled();
  });
  expect(
    screen.getByRole("button", { name: "Airdrop Network Museum x1" })
  ).toBeDisabled();
  fireEvent.click(save);
  await waitFor(() => expect(save).not.toBeInTheDocument());
  expect(runAirdropWrite).not.toHaveBeenCalled();
});

it("keeps sending disabled while the recorded Museum transaction needs review", () => {
  const { runAirdropWrite } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    false,
    "needsReview"
  );
  expect(screen.getByText("Needs review")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Airdrop Network Museum x1" })
  ).toBeDisabled();
  expect(runAirdropWrite).not.toHaveBeenCalled();
});

it("uses the settled backend hash even when this browser remembers a different receipt", () => {
  openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    true,
    "transactionVerified"
  );
  expect(
    screen.getByRole("link", { name: /^View Tx .* on Etherscan/ })
  ).toHaveAttribute(
    "href",
    `https://etherscan.io/tx/${recordedTransactionHash}`
  );
});

it.each([
  [State.Reserved, "Awaiting wallet"],
  [State.Submitted, "Sent"],
  [State.Confirmed, "Transaction verified"],
] as const)(
  "shows a %s manual batch after reload without blocking Artist",
  (state, label) => {
    const { runAirdropWrite } = openPhase0(
      ApiMemesAirdropPolicy.NetworkMuseum,
      false,
      false,
      false,
      [
        {
          id: "batch",
          batches: [
            { action: "NETWORK_MUSEUM_AIRDROP", recipients: [allocation] },
          ],
          owned: true,
          state,
          ...(state === State.Reserved ? {} : { hash: transactionHash }),
        },
      ]
    );
    expect(screen.getByText(label)).toBeVisible();
    if (state === State.Confirmed)
      expect(
        screen.getByRole("link", { name: /^View Tx .* on Etherscan/ })
      ).toHaveAttribute("href", `https://etherscan.io/tx/${transactionHash}`);
    expect(
      screen.getByRole("button", { name: "Airdrop Network Museum x1" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /airdrop to artist/i })
    ).toBeEnabled();
    if (state === State.Reserved)
      expect(
        screen.getByRole("button", { name: "Register transaction" })
      ).toBeVisible();
    if (state === State.Confirmed)
      expect(
        screen.getByRole("button", { name: "Save Network Museum completion" })
      ).toBeEnabled();
    expect(runAirdropWrite).not.toHaveBeenCalled();
  }
);

it("keeps Artist independent when the saved Museum allocation cannot load", () => {
  openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    false,
    false,
    [],
    true
  );
  expect(
    screen.getByRole("button", { name: /airdrop network museum/i })
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: /airdrop to artist/i })
  ).toBeEnabled();
  expect(screen.queryByRole("button", { name: /airdrop to team/i })).toBeNull();
});

const reserved: Reservation = {
  id: "owned",
  owned: true,
  batches: [{ action: "NETWORK_MUSEUM_AIRDROP", recipients: [allocation] }],
  state: State.Reserved,
};
it("requires the owner to explicitly confirm releasing an unsent batch", async () => {
  const { recover, runAirdropWrite } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    false,
    false,
    [reserved]
  );
  fireEvent.click(screen.getByRole("button", { name: "I didn’t submit" }));
  expect(recover).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Keep reservation" }));
  expect(
    screen.queryByRole("button", { name: "Confirm and release" })
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "I didn’t submit" }));
  recover.mockRejectedValueOnce(new Error("Wallet activity changed"));
  fireEvent.click(screen.getByRole("button", { name: "Confirm and release" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Wallet activity changed"
  );
  expect(recover).toHaveBeenCalledWith(reserved.id, undefined);
  expect(runAirdropWrite).not.toHaveBeenCalled();
});
it("offers recovery only to the operator who started the batch", () => {
  openPhase0(ApiMemesAirdropPolicy.NetworkMuseum, false, false, false, [
    { ...reserved, owned: false },
  ]);
  expect(screen.queryByText("I didn’t submit")).toBeNull();
  expect(screen.queryByText("Register transaction")).toBeNull();
});
it("can register a replacement without releasing the submitted batch", async () => {
  const { recover, runAirdropWrite } = openPhase0(
    ApiMemesAirdropPolicy.NetworkMuseum,
    false,
    false,
    false,
    [{ ...reserved, state: State.Submitted, hash: transactionHash }]
  );
  fireEvent.click(screen.getByText("Transaction recovery"));
  expect(screen.queryByText("I didn’t submit")).toBeNull();
  fireEvent.change(screen.getByLabelText("Transaction hash"), {
    target: { value: recordedTransactionHash },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Register a replacement transaction" })
  );
  await waitFor(() =>
    expect(recover).toHaveBeenCalledWith(reserved.id, recordedTransactionHash)
  );
  expect(runAirdropWrite).not.toHaveBeenCalled();
});
