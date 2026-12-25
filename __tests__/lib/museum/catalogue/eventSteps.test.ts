/**
 * @jest-environment node
 */
import { eventSteps } from "@/lib/museum/catalogue/events";
import type { Rec } from "@/lib/museum/catalogue/recordFields";

// A transfer into the Museum, shaped like a lot's receipt.
function receipt(subjectId: string, transaction: string): Rec {
  return {
    subjectId,
    profile: {
      kind: "transfer",
      body: { when: "2026-11-29T10:17:11Z", transaction },
    },
  } as unknown as Rec;
}

const link = (id: string) => ({
  label: id,
  href: `/museum/network/works/${id}`,
});

describe("eventSteps", () => {
  it("gives a transfer every work it moved, and names the one work only when there is one", () => {
    const many = `0x${"d7".repeat(32)}`;
    const one = `0x${"a1".repeat(32)}`;
    const works: Record<string, ReturnType<typeof link>[]> = {
      [many]: [link("w1"), link("w2"), link("w3")],
      [one]: [link("w4")],
    };
    const steps = eventSteps(
      [receipt("0x01", many), receipt("0x02", one)],
      (record) =>
        works[(record.profile?.body as { transaction: string }).transaction] ??
        []
    );
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({
      step: "received",
      transactionHash: many,
      work: null,
      works: [link("w1"), link("w2"), link("w3")],
    });
    expect(steps[1]).toMatchObject({ transactionHash: one, work: link("w4") });
    expect(steps[1]).not.toHaveProperty("works");
  });
});
