import { render, screen } from "@testing-library/react";

import {
  DoFieldInput,
  type FieldEnv,
} from "@/components/transactions/do/DoFieldInput";
import type { MessageKey } from "@/i18n/messages";
import { u64, type CeType } from "@/lib/chain/codec/schema";
import type { DoField } from "@/lib/chain-transactions/do/entry";
import type { Typed } from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";

/**
 * One field of a /transactions/do form
 * (components/transactions/do/DoFieldInput.tsx): its label, the input its
 * kind takes, and the words under it. Made-up data.
 */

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
    expect(input.value).toBe("2027-01-01T00:00:05");
  });
});
