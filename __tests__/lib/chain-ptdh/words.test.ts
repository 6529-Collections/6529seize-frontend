import type { Hex } from "viem";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import "@/i18n/namespaces/proxy-tdh";
import type { PtdhGrant, PtdhScope } from "@/lib/chain-ptdh/gateway";
import {
  dayText,
  giverWords,
  isLive,
  listWords,
  partyWords,
  profileGrantText,
  scopeParts,
  scopeWords,
  shortOf,
  statusWords,
  tdhText,
} from "@/lib/chain-ptdh/words";

const EN = "en-US" as const;
const DAY_MS = 86_400_000;
const ALICE: Hex = `0x${"0a".repeat(32)}`;
const WALLET: Hex = `0x1234${"00".repeat(16)}abcd`;
const WAVE: Hex = `0x${"0c".repeat(32)}`;
const DECISION: Hex = `0x${"0d".repeat(32)}`;
const CATEGORY: Hex = `0x${"0e".repeat(32)}`;

const families = (overrides: Partial<PtdhScope["families"]> = {}) => ({
  rep: false,
  nic: false,
  waveRep: false,
  decisions: false,
  ...overrides,
});

function scope(overrides: Partial<PtdhScope> = {}): PtdhScope {
  return {
    scopeId: `0x${"00".repeat(32)}`,
    flags: 0,
    unlimited: false,
    nic: false,
    repAnyCategory: false,
    repCategories: [],
    waveRepAnyWave: false,
    waveRepWaves: [],
    allDecisions: false,
    waves: [],
    decisions: [],
    families: families(),
    ...overrides,
  };
}

const grantOf = (
  status: PtdhGrant["status"],
  covers: Partial<PtdhScope["families"]>,
  votesEnded = false
) => ({ status, votesEnded, scope: scope({ families: families(covers) }) });

describe("profileGrantText", () => {
  it.each(MESSAGE_LOCALES)(
    "keeps both names in the grant instruction in %s",
    (locale) => {
      const sender = "alice";
      const recipient = "bob";
      const { grant, revoke } = profileGrantText(locale, sender, recipient);
      expect(grant).toContain(sender);
      expect(grant).toContain(recipient);
      expect(revoke).not.toBe("");
      expect(revoke).not.toMatch(/alice|bob|proxyTdh\.grant\./);
    }
  );
  it("keeps the Thai revoke instruction separate without a full stop", () => {
    expect(profileGrantText("th-TH", "alice", "bob")).toEqual({
      grant: "มอบ proxy TDH ของคุณจาก alice ถึง bob",
      revoke:
        "หากต้องการเพิกถอนการมอบสิทธิ์ ให้เลือก “สิ้นสุด proxy” ในแท็บ Proxy ของคุณเอง",
    });
  });
});

describe("tdhText", () => {
  it.each([
    ["0", "0"],
    ["999", "999"],
    ["1000", "1,000"],
    ["350000", "350,000"],
    ["18446744073709551615", "18,446,744,073,709,551,615"],
    ["-1234", "–"],
    ["", "–"],
    ["abc", "–"],
    ["1.5", "–"],
  ])("writes %p as %p", (amount, text) => {
    expect(tdhText(EN, amount)).toBe(text);
  });

  it.each([
    ["en-GB", "12,000"],
    ["de-DE", "12.000"],
  ] as const)("groups thousands as %s does", (locale, text) => {
    expect(tdhText(locale, "12000")).toBe(text);
  });
});

describe("listWords", () => {
  it.each([
    [[], ""],
    [["a"], "a"],
    [["a", "b"], "a and b"],
    [["a", "b", "c"], "a, b and c"],
  ])("joins %p", (items, text) => {
    expect(listWords(EN, items)).toBe(text);
  });
});

describe("dayText", () => {
  it("writes a TDH day as its UTC date, with no weekday", () => {
    expect(dayText(EN, Date.UTC(2027, 0, 9) / DAY_MS)).toBe("Jan 9, 2027");
    expect(dayText(EN, 0)).toBe("Jan 1, 1970");
  });

  it("writes the date as the reader's locale does", () => {
    const day = Date.UTC(2027, 0, 9) / DAY_MS;
    expect(dayText("en-GB", day)).toBe("9 Jan 2027");
    expect(dayText("de-DE", day)).toMatch(/^9\. Jan\.? 2027$/);
  });

  it("writes a day past any date as a dash", () => {
    expect(dayText(EN, Number.MAX_SAFE_INTEGER)).toBe("–");
  });
});

describe("shortOf", () => {
  it("cuts a long id and leaves a short one", () => {
    expect(shortOf(WALLET)).toBe("0x1234…abcd");
    expect(shortOf("0x12")).toBe("0x12");
  });
});

describe("scopeParts", () => {
  it("says all votes and ratings as one phrase", () => {
    expect(scopeParts(EN, scope({ unlimited: true, nic: true }))).toEqual([
      "all votes and ratings",
    ]);
  });

  it("names each part of a narrow scope in the node's order", () => {
    const parts = scopeParts(
      EN,
      scope({
        allDecisions: true,
        waves: [WAVE],
        decisions: [DECISION],
        repAnyCategory: true,
        repCategories: [
          { id: CATEGORY, name: "Art" },
          { id: CATEGORY, name: null },
        ],
        nic: true,
        waveRepAnyWave: true,
        waveRepWaves: [WAVE],
      }),
      { [WAVE]: { number: 12 } }
    );
    expect(parts).toEqual([
      "votes in every wave decision",
      "votes in wave 12's decisions",
      "votes in decision 0x0d0d…0d0d",
      "REP in any category",
      "REP in Art and a category",
      "NIC",
      "wave REP in any wave",
      "wave REP in wave 12",
    ]);
  });

  it("joins the parts into one phrase", () => {
    expect(
      scopeWords(
        EN,
        scope({ nic: true, repCategories: [], repAnyCategory: true })
      )
    ).toBe("REP in any category and NIC");
  });

  it("says nothing for an empty scope", () => {
    expect(scopeParts(EN, scope())).toEqual([]);
  });
});

describe("statusWords", () => {
  it("says a grant for votes starts after the next daily TDH update", () => {
    expect(statusWords(EN, grantOf("pending", { decisions: true }), true)).toBe(
      "Starts after the next daily TDH update"
    );
  });

  it("never shows the pending words for a ratings-only grant", () => {
    expect(statusWords(EN, grantOf("pending", { rep: true }), false)).toBe(
      "Active"
    );
  });

  it("says an active grant is active", () => {
    expect(statusWords(EN, grantOf("active", { nic: true }), true)).toBe(
      "Active"
    );
  });

  it("tells the grantor when votes count again after a grant for votes ends", () => {
    expect(statusWords(EN, grantOf("ended", { decisions: true }), true)).toBe(
      "Ended. Your votes count again after the next daily TDH update"
    );
  });

  it("says just ended to the holder, once votes are back, or for ratings", () => {
    expect(statusWords(EN, grantOf("ended", { decisions: true }), false)).toBe(
      "Ended"
    );
    expect(
      statusWords(EN, grantOf("ended", { decisions: true }, true), true)
    ).toBe("Ended");
    expect(statusWords(EN, grantOf("ended", { rep: true }), true)).toBe(
      "Ended"
    );
  });
});

describe("partyWords", () => {
  const handleOf = (id: Hex) => (id === ALICE ? "alice" : null);

  it("names an identity by its handle when the page knows it", () => {
    expect(
      partyWords(
        EN,
        { kind: "identity", principalId: ALICE, wallet: null },
        handleOf
      )
    ).toBe("alice");
    expect(giverWords(EN, { grantor: ALICE }, handleOf)).toBe("alice");
  });

  it("names an identity with no handle, a wallet, and nobody", () => {
    const other: Hex = `0x${"0b".repeat(32)}`;
    expect(
      partyWords(EN, { kind: "identity", principalId: other, wallet: null })
    ).toBe("identity 0x0b0b…0b0b");
    expect(
      partyWords(EN, { kind: "wallet", principalId: null, wallet: WALLET })
    ).toBe("wallet 0x1234…abcd");
    expect(partyWords(EN, null)).toBe("someone");
  });
});

describe("isLive", () => {
  it("is true for a pending or active grant only", () => {
    expect(isLive({ status: "pending" })).toBe(true);
    expect(isLive({ status: "active" })).toBe(true);
    expect(isLive({ status: "ended" })).toBe(false);
  });
});
