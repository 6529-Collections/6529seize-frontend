import { render, screen } from "@testing-library/react";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import type { ChainActionState } from "@/components/chain-identity/useChainAction";

const show = (state: ChainActionState) =>
  render(
    <ChainActionStatus
      state={state}
      onConfirm={jest.fn()}
      onCancel={jest.fn()}
    />
  );

const spinnerNear = (text: string) =>
  screen.getByText(text).closest("p")?.querySelector("svg") ?? null;

it.each([
  ["preparing", "Preparing the transaction."],
  ["signingDocument", "Check your wallet: sign your profile first."],
  ["signing", "Check your wallet."],
  [
    "sending",
    "Waiting for the 6529 Network to make your change final. This can take a few minutes.",
  ],
] as const)(
  "shows a spinner, hidden from screen readers, while %s",
  (kind, text) => {
    show({ kind });
    const spinner = spinnerNear(text);
    expect(spinner).not.toBeNull();
    expect(spinner).toHaveAttribute("aria-hidden", "true");
  }
);

it.each([
  ["done", "Done."],
  ["held", "Signed. Now the new wallet signs."],
] as const)("shows no spinner once it is %s", (kind, text) => {
  show({ kind });
  expect(spinnerNear(text)).toBeNull();
});

it("keeps each step in one polite live region", () => {
  const { container } = show({ kind: "sending" });
  const region = container.querySelector('[aria-live="polite"]');
  expect(region).toHaveAttribute("aria-atomic", "true");
  expect(region).toHaveTextContent(
    "Waiting for the 6529 Network to make your change final. This can take a few minutes."
  );
});
