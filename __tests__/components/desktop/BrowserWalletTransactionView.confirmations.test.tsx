import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getAddress } from "viem";
import { buildWalletTransactionVectors } from "@/__tests__/fixtures/desktop-wallet-transactions/vectors";
import BrowserWalletTransactionView from "@/components/desktop/BrowserWalletTransactionView";
import { checkWalletTransaction } from "@/lib/desktop/wallet-transactions";
import { describeWalletTransaction } from "@/lib/desktop/wallet-transactions/describe";

const call = jest.fn();
const readContract = jest.fn();
let clientUid = "first";

jest.mock("wagmi", () => ({
  usePublicClient: () => ({ uid: clientUid, call, readContract }),
}));

const vectors = buildWalletTransactionVectors();
const mint = "nextgen.mint accepts";
const publish = "test registry: provenance.publish accepts";
const send = () => screen.getByRole("button", { name: "Send" });
const simulation = () =>
  screen.findByRole("checkbox", { name: "Continue without simulation" });
const price = () =>
  screen.findByRole("checkbox", { name: /current mint price/ });
const publisher = () =>
  screen.findByRole("checkbox", { name: /permission to publish/ });

function view(name: string) {
  const vector = vectors.find((item) => item.name === name);
  if (!vector) throw new Error("Missing transaction fixture");
  const { transaction, chainId } = vector;
  const value = BigInt(transaction.value);
  const checked = checkWalletTransaction({ ...transaction, value }, chainId);
  if (!checked.ok) throw new Error("Expected an accepted transaction fixture");
  return (
    <BrowserWalletTransactionView
      locale="en-US"
      request={{
        method: "eth_sendTransaction",
        address: getAddress(transaction.from),
        chainId,
        transaction,
      }}
      description={describeWalletTransaction(checked, transaction.from, value)}
      expiresAt={Date.now() + 300_000}
    >
      {(canSend) => (
        <button type="button" disabled={!canSend}>
          Send
        </button>
      )}
    </BrowserWalletTransactionView>
  );
}

describe("Browser wallet confirmations for unavailable checks", () => {
  beforeEach(() => {
    clientUid = "first";
    call.mockRejectedValue(new Error("Simulation unavailable"));
    readContract.mockRejectedValue(new Error("Contract read unavailable"));
  });

  it("requires a separate mint price confirmation and clears both on retry", async () => {
    render(view(mint));
    await userEvent.click(await simulation());
    expect(send()).toBeDisabled();
    await userEvent.click(await price());
    expect(send()).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(await price()).not.toBeChecked();
    await userEvent.click(await price());
    expect(send()).toBeDisabled();
    await userEvent.click(await simulation());
    expect(send()).toBeEnabled();
  });

  it("keeps keyboard focus on the choice and returns to the checks on retry", async () => {
    const user = userEvent.setup();
    render(view(mint));
    const choice = await simulation();
    choice.focus();
    await user.keyboard("[Space]");
    expect(choice).toHaveFocus();
    expect(choice).toBeChecked();
    expect(send()).toBeDisabled();
    await user.click(await price());
    expect(send()).toBeEnabled();
    choice.focus();
    await user.keyboard("[Space]");
    expect(choice).not.toBeChecked();
    expect(send()).toBeDisabled();

    const retry = screen.getByRole("button", { name: "Check again" });
    const checks = retry.parentElement;
    retry.focus();
    await user.keyboard("[Enter]");
    expect(checks).toHaveFocus();
    expect(await price()).not.toBeChecked();
    expect(await simulation()).not.toBeChecked();
  });

  it("keeps the publisher confirmation separate across clients and requests", async () => {
    const { rerender } = render(view(publish));
    await userEvent.click(await publisher());
    expect(send()).toBeDisabled();
    await userEvent.click(await simulation());
    expect(send()).toBeEnabled();

    clientUid = "second";
    rerender(view(publish));
    expect(await publisher()).not.toBeChecked();
    await userEvent.click(await simulation());
    expect(send()).toBeDisabled();
    await userEvent.click(await publisher());
    expect(send()).toBeEnabled();

    rerender(view(mint));
    expect(await price()).not.toBeChecked();
    await userEvent.click(await price());
    expect(send()).toBeDisabled();
    rerender(view(publish));
    expect(await publisher()).not.toBeChecked();
    expect(send()).toBeDisabled();
  });

  it("retains the high-impact confirmation when only price is unavailable", async () => {
    call.mockResolvedValue({ data: "0x" });
    render(view("nextgen.mint to another wallet is high impact"));
    await userEvent.click(await price());
    expect(send()).toBeDisabled();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "I understand" })
    );
    expect(send()).toBeEnabled();
    await userEvent.click(await price());
    expect(send()).toBeDisabled();
  });

  it("offers only a retry for a price mismatch and missing simulation", async () => {
    readContract.mockResolvedValue(0n);
    render(view(mint));
    await screen.findByText(/does not match the current price/);
    expect(send()).toBeDisabled();
    expect(
      screen.queryByText("Continue without simulation")
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
  });

  it("offers only a retry for a publisher denial and missing simulation", async () => {
    readContract.mockResolvedValueOnce(
      "0x1111111111111111111111111111111111111111"
    );
    readContract.mockResolvedValue(false);
    render(view(publish));
    await screen.findByText(/neither a publisher nor the owner/);
    expect(send()).toBeDisabled();
    expect(
      screen.queryByText("Continue without simulation")
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
  });
});
