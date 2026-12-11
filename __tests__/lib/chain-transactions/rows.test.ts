/**
 * @jest-environment node
 */
import messages from "@/i18n/messages/transactions.en-US.json";
import { opsFacts } from "@/lib/chain-transactions/reads";
import {
  offeredGroups,
  runningGroups,
  TX_GROUPS,
} from "@/lib/chain-transactions/rows";

/**
 * The Transactions page's rows: each shows only while GET /v1/ops lists
 * its operation, Claim only where the chain holds transfers now, and
 * every row has its words, with no op codes or xTDH on the screen.
 */

const ALL = new Set(TX_GROUPS.flatMap((g) => g.rows.map((r) => r.op)));
const words = messages as Readonly<Record<string, string>>;
const ids = (groups: ReturnType<typeof runningGroups>) =>
  groups.flatMap((g) => g.rows.map((r) => `${g.id}.${r.id}`));

describe("the rows the chain runs", () => {
  it("shows every row when the chain runs every operation", () => {
    expect(ids(runningGroups(ALL))).toHaveLength(
      TX_GROUPS.flatMap((g) => g.rows).length
    );
  });

  it("shows only the rows whose operation is listed, and drops empty groups", () => {
    const groups = runningGroups(new Set(["BALANCE_TRANSFER", "PTDH_GRANT"]));
    expect(ids(groups)).toEqual(["money.send", "money.ask", "tdh.grant"]);
    expect(groups.map((g) => g.id)).toEqual(["money", "tdh"]);
  });

  it("shows nothing for a chain that lists nothing", () => {
    expect(runningGroups(new Set())).toEqual([]);
  });

  it("takes the list from the ops read, ignoring rows without a name", () => {
    const facts = opsFacts({
      ruleVersion: 11,
      maxValidityMs: 86_400_000,
      currencyAsset: `0x${"AB".repeat(32)}`,
      ops: [{ name: "PENDING_CLAIM" }, { opType: 2305 }, "BALANCE_TRANSFER"],
    });
    expect(facts?.names).toEqual(new Set(["PENDING_CLAIM"]));
    expect(facts?.currencyAsset).toBe(`0x${"ab".repeat(32)}`);
    expect(opsFacts({ ops: [] })).toBeNull();
  });
});

describe("Claim", () => {
  const names = new Set(["BALANCE_TRANSFER", "PENDING_CLAIM"]);

  it("isn't offered where the chain holds no transfers now", () => {
    expect(ids(offeredGroups(names, false))).toEqual([
      "money.send",
      "money.ask",
    ]);
  });

  it("is offered where it does, or before the held read answers", () => {
    expect(ids(offeredGroups(names, true))).toContain("money.claim");
    expect(ids(offeredGroups(names, null))).toContain("money.claim");
  });
});

describe("every row", () => {
  const rows = TX_GROUPS.flatMap((g) =>
    g.rows.map((r) => ({ ...r, group: g }))
  );

  it("has a name, a line and a group label", () => {
    for (const r of rows) {
      expect(words[r.name]).toEqual(expect.any(String));
      expect(words[r.line]).toEqual(expect.any(String));
      expect(words[r.group.label]).toEqual(expect.any(String));
    }
  });

  it("opens a screen or a page on 6529.io, or says where it is done", () => {
    for (const r of rows) {
      if (r.where.kind === "screen" || r.where.kind === "link") {
        expect(r.where.href).toMatch(/^\/[a-z]/);
      } else {
        expect(words[`transactions.where.${r.where.kind}`]).toEqual(
          expect.any(String)
        );
      }
    }
  });

  it("is unique in its group", () => {
    for (const g of TX_GROUPS) {
      expect(new Set(g.rows.map((r) => r.id)).size).toBe(g.rows.length);
    }
  });
});

describe("the page's words", () => {
  const all = Object.values(words);

  it("show no op codes, no op names and no xTDH", () => {
    for (const text of all) {
      expect(text).not.toMatch(/0x[0-9a-fA-F]{4}\b(?![0-9a-fA-F])/);
      expect(text).not.toMatch(/\b[A-Z]{2,}_[A-Z_]+\b/);
      expect(text).not.toMatch(/xTDH/i);
    }
  });

  it("say identity, not profile", () => {
    for (const text of all) {
      expect(text).not.toMatch(/\bprofiles?\b/i);
    }
  });
});
