import { fireEvent, render, screen } from "@testing-library/react";

import {
  DoFieldInput,
  type FieldEnv,
} from "@/components/transactions/do/DoFieldInput";
import type { MessageKey } from "@/i18n/messages";
import {
  address,
  bytes,
  bytes32,
  u8,
  type CeType,
} from "@/lib/chain/codec/schema";
import type { DoField, DoSay } from "@/lib/chain-transactions/do/entry";
import type { Typed } from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";

/**
 * A word field of a /transactions/do form, and a text field its entry
 * encodes to bytes (components/transactions/do/DoFieldInput.tsx): each a
 * text box, the word's in a fixed-width face with what one looks like
 * below it, and each field's problem in its own words. Also a flags
 * field's ticks, as many bits as its type holds. Made-up values.
 */

const WORD = `0x${"0a1b2c3d".repeat(8)}`;

const ENV: FieldEnv = {
  locale: "en-US",
  busy: false,
  slug: "test-entry",
  rowId: "noHelp",
  problems: new Map(),
  waiting: new Set(),
  hidden: new Set(),
  picks: () => [],
  pickNotes: () => [],
  ops: [],
  lookup: () => undefined,
};

function Field({
  how,
  type,
  typed = null,
  problem = null,
  onChange = () => undefined,
}: {
  readonly how: DoField;
  readonly type: CeType;
  readonly typed?: Typed;
  readonly problem?: DoSay | null;
  readonly onChange?: (typed: unknown) => void;
}) {
  const field: FormField = {
    name: "model",
    path: "model",
    type,
    how,
    // No words of its own, so the field is called "Detail".
    label: "transactions.fields.noWordsHere" as MessageKey,
    optional: false,
  };
  return (
    <DoFieldInput
      field={field}
      at="model"
      top
      typed={typed}
      onChange={onChange}
      env={
        problem === null
          ? ENV
          : { ...ENV, problems: new Map([["model", problem]]) }
      }
    />
  );
}

describe("a word field", () => {
  it("is a text box in a fixed-width face, with what a word looks like below it", () => {
    const onChange = jest.fn();
    render(<Field how={{ kind: "word" }} type={bytes32} onChange={onChange} />);
    const box = screen.getByLabelText("Detail");
    expect(box).toHaveClass("tw-font-mono");
    expect(box).toHaveAccessibleDescription(
      "0x and 64 characters, digits and a to f."
    );
    fireEvent.change(box, { target: { value: WORD } });
    expect(onChange).toHaveBeenLastCalledWith(WORD);
  });

  it("says under it what a word is when what's typed isn't one", () => {
    render(
      <Field
        how={{ kind: "word" }}
        type={bytes32}
        problem={{ words: "transactions.doScreen.problem.word" }}
      />
    );
    expect(
      screen.getByText("Enter 0x and 64 characters, digits and a to f.")
    ).toBeInTheDocument();
  });
});

describe("a flags field in a form", () => {
  const bits = (...values: number[]): DoField => ({
    kind: "flags",
    bits: values.map((value) => ({
      value,
      words: "transactions.where.coming" as MessageKey,
    })),
  });

  it("shows a tick for each bit its type holds, and none when one is too big", () => {
    const { unmount } = render(<Field how={bits(1, 128)} type={u8} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    unmount();
    render(<Field how={bits(1, 256)} type={u8} />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("names its ticks' group with the field's label", () => {
    render(<Field how={bits(1, 2)} type={u8} />);
    expect(screen.getByRole("group", { name: "Detail" })).toBeInTheDocument();
  });
});

describe("a file field in a form", () => {
  it("names the group of the file's items with the field's label", () => {
    const wallet = `0x${"01".repeat(20)}`;
    const typed: Typed = {
      name: "wallets.txt",
      picked: [],
      items: [
        {
          key: wallet,
          value: wallet,
          say: { words: "transactions.where.coming" as MessageKey },
        },
      ],
    };
    render(
      <Field
        how={{ kind: "file", read: () => null }}
        type={address}
        typed={typed}
      />
    );
    expect(
      screen.getByLabelText("Detail", { selector: "input" })
    ).toHaveAttribute("type", "file");
    expect(
      screen.getByRole("radiogroup", { name: "Detail" })
    ).toBeInTheDocument();
  });
});

describe("a text field its entry encodes to bytes", () => {
  it("is a plain text box that says when it can't take what was entered", () => {
    render(
      <Field
        how={{ kind: "text", bytes: () => null }}
        type={bytes(64)}
        problem={{ words: "transactions.doScreen.problem.text" }}
      />
    );
    expect(screen.getByLabelText("Detail")).not.toHaveClass("tw-font-mono");
    expect(
      screen.getByText("This can't be used here. Check what you entered.")
    ).toBeInTheDocument();
  });
});
