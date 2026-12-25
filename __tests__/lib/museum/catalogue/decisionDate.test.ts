import { decisionDate } from "@/lib/museum/catalogue/decisions";

const NS = "6529networkmuseum";

/** A Museum decision re-versioned on 29 November, its Museum record giving `ext`. */
function draft(type: string, ext: Record<string, unknown> | null) {
  return {
    type,
    decidedBy: "museum",
    observation: null,
    record: {
      recordType: "PRV_DECISION",
      profile: {
        recordType: "PRV_DECISION",
        ns: NS,
        effectiveAt: "2026-11-29T21:25:57Z",
      },
      content: { payload: ext === null ? {} : { ext: { [NS]: ext } } },
    },
  } as never;
}

describe("decisionDate for a Museum decision", () => {
  it("dates an accession by its accession event", () => {
    expect(
      decisionDate(
        draft("accession", {
          effective_at: "2026-08-02T06:30:00Z",
          events: [
            { event_type: "custody", occurred_at: "2026-08-01T13:25:47Z" },
            { event_type: "accession", occurred_at: "2026-08-02T06:30:00Z" },
          ],
        })
      )
    ).toBe("2026-08-02T06:30:00Z");
  });

  it("dates a gift acceptance by its formal acceptance date, not the later version", () => {
    expect(
      decisionDate(
        draft("giftAcceptance", {
          formal_acceptance_date: "2026-08-01T22:55:00Z",
        })
      )
    ).toBe("2026-08-01T22:55:00Z");
    // Without it, the record's stated effective time.
    expect(
      decisionDate(
        draft("giftAcceptance", { effective_at: "2026-08-12T22:24:36.387Z" })
      )
    ).toBe("2026-08-12T22:24:36.387Z");
  });

  it("falls back to the record's stated effective time, then the registry's", () => {
    expect(
      decisionDate(draft("approval", { effective_at: "2026-09-02T10:00:00Z" }))
    ).toBe("2026-09-02T10:00:00Z");
    expect(decisionDate(draft("approval", null))).toBe("2026-11-29T21:25:57Z");
  });
});
