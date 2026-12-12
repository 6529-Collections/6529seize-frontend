// Made-up identities, keys and figures: test data only.
import { fireEvent, render, screen } from "@testing-library/react";
import type { Hex } from "viem";

import GrantPicker from "@/components/transactions/wallet/GrantPicker";
import { msText } from "@/lib/chain-transactions/records/format";
import type { KeyGrant } from "@/lib/chain-transactions/wallet/grants";

/**
 * The permission picker lists the permissions an identity can take back,
 * one radio each, saying who each lets sign, how many kinds of
 * transaction it covers, when it starts and ends, and what is left of its
 * fee limit.
 */

const CURRENCY: Hex = `0x${"c3".repeat(32)}`;
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

const grant = (id: string, over: Partial<KeyGrant["grant"]> = {}) => ({
  grantId: `0x${id.repeat(32)}` as Hex,
  version: 1,
  grantor: `0x${"a1".repeat(32)}` as Hex,
  granteeKind: 1,
  grantee: `0x${id.repeat(32)}` as Hex,
  ops: [0x0102, 0x0701],
  flags: 0,
  budgets: [
    {
      kind: 4,
      assetId: CURRENCY,
      limit: 2n * 10n ** 18n,
      spent: 5n * 10n ** 17n,
      left: 15n * 10n ** 17n,
    },
  ],
  notBefore: NOW - DAY,
  expiresAt: NOW + 30 * DAY,
  status: "active" as const,
  live: true,
  createdHeight: 40,
  ...over,
});

const ROWS: KeyGrant[] = [
  {
    keyId: `0x${"00".repeat(12)}${"f6".repeat(20)}`,
    keyType: 1,
    grant: grant("22", {
      ops: [0x0102],
      notBefore: NOW + DAY,
      expiresAt: NOW + 10 * DAY,
      budgets: [],
    }),
  },
  {
    keyId: `0x${"e5".repeat(32)}`,
    keyType: 2,
    grant: grant("11", { expiresAt: NOW - DAY, live: false }),
  },
];

function renderPicker(value: Hex | null = null, rows = ROWS) {
  const onChange = jest.fn();
  render(
    <GrantPicker
      locale="en-US"
      name="permission"
      grants={rows}
      value={value}
      onChange={onChange}
      currencyAsset={CURRENCY}
      nowMs={NOW}
    />
  );
  return onChange;
}

describe("GrantPicker", () => {
  it("names each permission plainly, with its kinds, dates and fees left", () => {
    renderPicker();
    expect(
      screen.getByRole("group", { name: "Permission to end" })
    ).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(screen.getByText("Wallet 0xf6f6f6…f6f6f6")).toBeInTheDocument();
    expect(
      screen.getByText(
        `one kind of transaction · starts ${msText("en-US", BigInt(NOW + DAY))} · ends ${msText("en-US", BigInt(NOW + 10 * DAY))}`
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("App or device key 0xe5e5e5…e5e5e5")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `2 kinds of transaction · ended ${msText("en-US", BigInt(NOW - DAY))} · 1.50 of 2.00 $fake6529 left for fees`
      )
    ).toBeInTheDocument();
  });

  it("marks the picked one and hands back the row picked", () => {
    const onChange = renderPicker(`0x${"22".repeat(32)}`);
    const [first, second] = screen.getAllByRole("radio");
    expect(first).toBeChecked();
    expect(second).not.toBeChecked();
    fireEvent.click(second as HTMLElement);
    expect(onChange).toHaveBeenCalledWith(ROWS[1]);
  });

  it("says when there is nothing to take back", () => {
    renderPicker(null, []);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(
      screen.getByText("Your identity has no permissions to take back.")
    ).toBeInTheDocument();
  });
});
