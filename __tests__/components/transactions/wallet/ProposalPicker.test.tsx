// Made-up wallets, proposals and figures: test data only.
import { fireEvent, render, screen } from "@testing-library/react";
import type { Hex } from "viem";

import ProposalPicker from "@/components/transactions/wallet/ProposalPicker";
import { msText } from "@/lib/chain-transactions/records/format";
import type { ProposalRow } from "@/lib/chain-transactions/wallet/shared";

/**
 * The proposal picker lists a shared wallet's proposals, one radio each,
 * saying what each does, who proposed it, how many members approved, and
 * until when it's open. One that takes no more answers says why and
 * can't be picked.
 */

const CURRENCY: Hex = `0x${"c3".repeat(32)}`;
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const WALLET_A = `0x${"a7".repeat(20)}`;
const WALLET_B = `0x${"b8".repeat(20)}`;

const row = (id: string, over: Partial<ProposalRow> = {}): ProposalRow => ({
  proposalId: `0x${id.repeat(32)}`,
  schemaVersion: 2,
  account: `0x${"5a".repeat(32)}`,
  closed: null,
  pair: { opType: 0x0901, opVersion: 1, kind: "payment" },
  creator: null,
  createdMs: NOW - DAY,
  expiresMs: NOW + 7 * DAY,
  queuedMs: 0,
  memberApprovals: 0,
  actionHash: `0x${id.repeat(32)}`,
  payment: {
    assetId: CURRENCY,
    amount: 25n * 10n ** 18n,
    to: WALLET_B,
  },
  ...over,
});

const ROWS: ProposalRow[] = [
  row("11"),
  row("22", {
    pair: { opType: 0x0105, opVersion: 1, kind: "changeRules" },
    creator: WALLET_A,
    memberApprovals: 1,
    payment: null,
  }),
  row("33", { memberApprovals: 2, queuedMs: NOW - 3_600_000 }),
  row("44", { closed: "rulesChanged", memberApprovals: 3 }),
  row("55", { expiresMs: NOW - DAY }),
];

function renderPicker(value: string | null = null, rows = ROWS) {
  const onChange = jest.fn();
  render(
    <ProposalPicker
      locale="en-US"
      name="proposal"
      proposals={rows}
      value={value}
      onChange={onChange}
      currencyAsset={CURRENCY}
      nowMs={NOW}
    />
  );
  return onChange;
}

const time = (ms: number) => msText("en-US", BigInt(ms));

describe("ProposalPicker", () => {
  it("says what each proposal does, who made it, its approvals and its end", () => {
    renderPicker();
    expect(screen.getByRole("group", { name: "Proposal" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    expect(
      screen.getAllByText("Pays 25.00 $fake6529 to 0xb8b8b8…b8b8b8")
    ).toHaveLength(4);
    expect(
      screen.getByText(`no approvals yet · open until ${time(NOW + 7 * DAY)}`)
    ).toBeInTheDocument();
    expect(screen.getByText("New rules")).toBeInTheDocument();
    expect(
      screen.getByText(
        `proposed by 0xa7a7a7…a7a7a7 · 1 member approved · open until ${time(NOW + 7 * DAY)}`
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `2 members approved · waiting since ${time(NOW - 3_600_000)}`
      )
    ).toBeInTheDocument();
  });

  it("says why a closed one takes no answers, and doesn't let it be picked", () => {
    const onChange = renderPicker();
    expect(
      screen.getByText("3 members approved · closed when the rules changed")
    ).toBeInTheDocument();
    expect(
      screen.getByText(`no approvals yet · time ran out ${time(NOW - DAY)}`)
    ).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => (radio as HTMLInputElement).disabled)).toEqual(
      [false, false, false, true, true]
    );
    fireEvent.click(radios[3] as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("marks the picked one and hands back the row picked", () => {
    const onChange = renderPicker(`0x${"11".repeat(32)}`);
    const [first, second] = screen.getAllByRole("radio");
    expect(first).toBeChecked();
    expect(second).not.toBeChecked();
    fireEvent.click(second as HTMLElement);
    expect(onChange).toHaveBeenCalledWith(ROWS[1]);
  });

  it("names a payment of another asset, or to an identity, plainly", () => {
    renderPicker(null, [
      row("66", {
        payment: { assetId: `0x${"9e".repeat(32)}`, amount: 1n, to: WALLET_B },
      }),
      row("77", {
        payment: {
          assetId: CURRENCY,
          amount: 10n ** 18n,
          to: `0x${"1d".repeat(32)}`,
        },
      }),
      row("88", {
        payment: { assetId: CURRENCY, amount: 10n ** 18n, to: null },
      }),
      row("99", { payment: null }),
    ]);
    expect(
      screen.getByText("Pays another asset to 0xb8b8b8…b8b8b8")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Pays 1.00 $fake6529 to 0x1d1d1d…1d1d1d")
    ).toBeInTheDocument();
    expect(screen.getByText("Pays 1.00 $fake6529")).toBeInTheDocument();
    expect(screen.getByText("A payment")).toBeInTheDocument();
  });

  it("says when a shared wallet has no proposals", () => {
    renderPicker(null, []);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(
      screen.getByText("This shared wallet has no proposals.")
    ).toBeInTheDocument();
  });
});
