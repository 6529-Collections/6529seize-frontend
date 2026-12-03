import { render, screen } from "@testing-library/react";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import type { ChainActionState } from "@/components/chain-identity/useChainAction";

const SENDING =
  "Waiting for the 6529 Network to make your change final. That takes about 15 minutes.";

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
  ["signingDocument", "Check your wallet: sign your details first."],
  ["signing", "Check your wallet."],
  ["sending", SENDING],
  ["holding", "Giving your signature to 6529.io to hold for the new wallet."],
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

it("keeps the line's height: the spinner's box sits at the top of the line", () => {
  // Aligned on its synthesized baseline (the spinner's bottom edge) the box
  // would make the line taller while it shows; jsdom has no layout, so the
  // class that prevents it is what can be checked here.
  show({ kind: "sending" });
  expect(spinnerNear(SENDING)?.parentElement).toHaveClass("tw-align-top");
});

it("stops the spinner for people who ask for reduced motion", () => {
  show({ kind: "sending" });
  const spinner = spinnerNear(SENDING);
  expect(spinner?.parentElement).toHaveClass(
    "motion-reduce:[&_svg]:tw-animate-none"
  );
});

it("keeps each step in one polite live region", () => {
  const { container } = show({ kind: "sending" });
  const region = container.querySelector('[aria-live="polite"]');
  expect(region).toHaveAttribute("aria-atomic", "true");
  expect(region).toHaveTextContent(SENDING);
});
