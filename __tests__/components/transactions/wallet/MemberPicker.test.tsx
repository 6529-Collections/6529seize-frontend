// Made-up wallets and figures: test data only.
import { fireEvent, render, screen } from "@testing-library/react";

import MemberPicker from "@/components/transactions/wallet/MemberPicker";
import { lockAt, lockWaitNote } from "@/lib/chain-transactions/wallet/lock";
import { msText } from "@/lib/chain-transactions/records/format";
import type { RuleMember } from "@/lib/chain-transactions/wallet/policyRules";
import type { WalletRulesRead } from "@/lib/chain-transactions/wallet/walletRules";

/**
 * The member picker lists a wallet's members, one checkbox each, named by
 * kind and short address, and hands back the picked addresses in the
 * rules' order. A member with no address can't be picked.
 */

const P = `0x${"a1".repeat(20)}`;
const B = `0x${"b2".repeat(20)}`;
const R = `0x${"c3".repeat(20)}`;
const MEMBERS: RuleMember[] = [
  { index: 0, kind: 1, address: P },
  { index: 1, kind: 1, address: B },
  { index: 2, kind: 3, address: R },
  { index: 3, kind: 2, address: null },
];

function renderPicker(
  picked: string[],
  note?: (m: RuleMember) => string | null
) {
  const onChange = jest.fn();
  render(
    <MemberPicker
      locale="en-US"
      name="signers"
      members={MEMBERS}
      picked={picked}
      onChange={onChange}
      note={note}
    />
  );
  return onChange;
}

describe("MemberPicker", () => {
  it("names each member by kind and address, and keeps one with no address off", () => {
    renderPicker([B]);
    expect(
      screen.getByRole("group", { name: "Members who sign" })
    ).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.map((b) => (b as HTMLInputElement).checked)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(boxes[3]).toBeDisabled();
    expect(screen.getByText("Wallet 0xa1a1a1…a1a1a1")).toBeInTheDocument();
    expect(
      screen.getByText("Recovery contact 0xc3c3c3…c3c3c3")
    ).toBeInTheDocument();
    expect(screen.getByText("Member 4")).toBeInTheDocument();
  });

  it("hands back the picked members in the rules' order", () => {
    const onChange = renderPicker([B]);
    fireEvent.click(screen.getAllByRole("checkbox")[0] as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith([P, B]);
  });

  it("takes a member off when its box is cleared", () => {
    const onChange = renderPicker([P, B]);
    fireEvent.click(screen.getAllByRole("checkbox")[0] as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith([B]);
  });

  it("says when a member that must wait can lock alone again", () => {
    const until = 1_800_100_000_000;
    const read = {
      wallet: P,
      timeMs: 1_800_000_000_000,
      balance: 0n,
      policy: {
        members: MEMBERS,
        nodes: [],
        dailyLimit: 0n,
        recoveryDelayDays: 7,
        soloStop: null,
      },
      lock: null,
      cooldown: [{ member: R, untilMs: until }],
      pending: null,
      lastSoloStopMs: 0,
      soloStopAgainAtMs: null,
    } satisfies WalletRulesRead;
    renderPicker([], lockWaitNote("en-US", lockAt(read, read.timeMs)));
    expect(
      screen.getByText(
        `can lock alone again on ${msText("en-US", BigInt(until))}`
      )
    ).toBeInTheDocument();
    expect(screen.getAllByText(/can lock alone again/)).toHaveLength(1);
  });
});
