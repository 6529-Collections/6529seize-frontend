import { render, screen, within } from "@testing-library/react";

import {
  DoFieldInput,
  type FieldEnv,
} from "@/components/transactions/do/DoFieldInput";
import { registerSourceMessages } from "@/i18n/messageRegistry";
import type { MessageKey } from "@/i18n/messages";
import {
  address,
  list,
  u128,
  u64,
  type CeType,
} from "@/lib/chain/codec/schema";
import type { DoField, DoPickItem } from "@/lib/chain-transactions/do/entry";
import type { Typed } from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";

/**
 * One field of a /transactions/do form
 * (components/transactions/do/DoFieldInput.tsx): its label, the input its
 * kind takes, and the words under it. Made-up data: this wallet holds
 * nothing on any chain.
 */

const WALLET = "0x1111111111111111111111111111111111111111";

const ENV: FieldEnv = {
  locale: "en-US",
  busy: false,
  slug: "test",
  rowId: "noHelp",
  problems: new Map(),
  waiting: new Set(),
  hidden: new Set(),
  picks: () => [],
  pickNotes: () => [],
  ops: [],
  lookup: () => undefined,
};

const leaf = (name: string, type: CeType, how: DoField): FormField => ({
  name,
  path: name,
  type,
  how,
  label: `transactions.fields.${name}` as MessageKey,
  optional: false,
});

function show(field: FormField, typed: Typed, env: FieldEnv = ENV) {
  return render(
    <DoFieldInput
      field={field}
      at={field.path}
      top
      typed={typed}
      onChange={() => {}}
      env={env}
    />
  );
}

describe("a field of the change screen", () => {
  it("takes a date and time to the second, and shows one it was given with its seconds", () => {
    show(leaf("expiresAt", u64, { kind: "timeS" }), "2027-01-01T00:00:05");
    const input = screen.getByLabelText("Ends") as HTMLInputElement;
    expect(input.type).toBe("datetime-local");
    // Without a step of one second the browser refuses a time with seconds.
    expect(input.step).toBe("1");
    // A browser writes 00:00:05; jsdom adds .000 once a time has seconds.
    expect(input.value).toMatch(/^2027-01-01T00:00:05(\.000)?$/);
  });

  it("says an amount of $fake6529 is in $fake6529 with up to 18 places, and says nothing so of another asset's", () => {
    const words = "An amount in $fake6529, up to 18 decimal places.";
    const { unmount } = show(leaf("amount", u128, { kind: "amount" }), null);
    expect(screen.queryAllByText(words)).toHaveLength(1);
    unmount();
    show(
      leaf("amount", u128, { kind: "amount", decimals: { places: 6 } }),
      null
    );
    expect(screen.queryByText(words)).toBeNull();
  });

  it("keeps the UTC words beside the entry's help on a date, and shows the help alone elsewhere", () => {
    registerSourceMessages({
      "transactions.do.helpRow.fields.expiresAt.help": "When access ends.",
      "transactions.do.helpRow.fields.delegate.help": "Who is given access.",
    });
    const env = { ...ENV, rowId: "helpRow" };
    const { unmount } = show(
      leaf("expiresAt", u64, { kind: "timeS" }),
      null,
      env
    );
    expect(screen.getByText("When access ends.")).toBeInTheDocument();
    expect(screen.queryAllByText("A date and time in UTC.")).toHaveLength(1);
    unmount();
    show(leaf("delegate", address, { kind: "wallet" }), null, env);
    expect(screen.getByText("Who is given access.")).toBeInTheDocument();
    expect(
      screen.queryByText("A wallet address: 0x and 40 characters.")
    ).toBeNull();
  });

  it("names a pick's items and a list's rows by the field's label, and labels no input that isn't there", () => {
    const items: readonly DoPickItem[] = [
      { key: "a", value: 1, say: { words: "transactions.where.coming" } },
      { key: "b", value: 2, say: { words: "transactions.where.onPages" } },
    ];
    const { unmount } = show(
      leaf("tokenId", u64, { kind: "pick", items: () => items }),
      null,
      { ...ENV, picks: () => items }
    );
    expect(screen.queryAllByRole("radiogroup", { name: "Token" })).toHaveLength(
      1
    );
    unmount();
    const item = leaf("grantees", address, { kind: "wallet" });
    const grantees: FormField = {
      ...leaf("grantees", list(address, 4), {
        kind: "list",
        item: { kind: "wallet" },
      }),
      item: { ...item, path: "grantees[]" },
      maxItems: 4,
    };
    const { container } = show(grantees, [WALLET]);
    const rows = screen.getByRole("group", { name: "Recipients" });
    expect(within(rows).getByRole("textbox")).toHaveValue(WALLET);
    const labels = Array.from(
      container.querySelectorAll<HTMLLabelElement>("label[for]")
    );
    expect(labels).toHaveLength(1);
    for (const label of labels) {
      expect(document.getElementById(label.htmlFor)).not.toBeNull();
    }
  });
});
