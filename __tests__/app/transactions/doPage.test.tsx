import { render } from "@testing-library/react";

import TransactionsDo, {
  generateMetadata,
} from "@/app/transactions/do/[slug]/page";
import { DO_ENTRIES } from "@/lib/chain-transactions/do/entries";
import type { RowWhere, TxRow } from "@/lib/chain-transactions/rows";

/**
 * The /transactions/do/{slug} page: the screen of the entry that declares
 * the slug, where the Transactions page has a row opening it; not found
 * for any other slug, and while the build has no Transactions page.
 */

let mockPageOn = true;
const mockScreen = jest.fn();

jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
jest.mock("@/components/providers/metadata", () => ({
  getAppMetadata: (
    meta: Readonly<Record<string, unknown>>,
    options: Readonly<Record<string, unknown>>
  ) => ({ ...meta, ...options }),
}));
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: () => mockPageOn,
}));
jest.mock("@/app/transactions/do/[slug]/DoScreenStub", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockScreen(props);
    return null;
  },
}));
// Two entries: one a row opens, one whose row still says "not yet".
jest.mock("@/lib/chain-transactions/do/entries", () => ({
  DO_ENTRIES: [
    { op: "PTDH_END_SET", slug: "change-end-date", actor: "identity" },
    { op: "HANDLE_RELEASE", slug: "release-handle", actor: "identity" },
  ],
}));
jest.mock("@/lib/chain-transactions/rows", () => {
  const actual: typeof import("@/lib/chain-transactions/rows") =
    jest.requireActual("@/lib/chain-transactions/rows");
  const where = (row: TxRow): RowWhere => {
    if (row.op === "PTDH_END_SET") {
      return { kind: "screen", href: "/transactions/do/change-end-date" };
    }
    return row.op === "HANDLE_RELEASE" ? { kind: "notYet" } : row.where;
  };
  return {
    ...actual,
    offeredGroups: (...args: Parameters<typeof actual.offeredGroups>) =>
      actual.offeredGroups(...args).map((g) => ({
        ...g,
        rows: g.rows.map((row) => ({ ...row, where: where(row) })),
      })),
  };
});

const at = (slug: string) => ({ params: Promise.resolve({ slug }) });

beforeEach(() => {
  mockPageOn = true;
  mockScreen.mockClear();
});

describe("/transactions/do/{slug}", () => {
  it("shows the screen of the entry that declares the slug", async () => {
    render(await TransactionsDo(at("change-end-date")));
    expect(mockScreen).toHaveBeenCalledTimes(1);
    expect(mockScreen).toHaveBeenCalledWith({ entry: DO_ENTRIES[0] });
  });

  it.each([
    ["a slug whose row says not yet", "release-handle"],
    ["its row's own id", "endDate"],
    ["words its entry doesn't declare", "end-date"],
    ["capitals", "CHANGE-END-DATE"],
    ["a slug no entry declares", "send"],
  ])("is not found for %s", async (_case, slug) => {
    await expect(TransactionsDo(at(slug))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("is not found while the build has no Transactions page", async () => {
    mockPageOn = false;
    await expect(TransactionsDo(at("change-end-date"))).rejects.toThrow(
      "NEXT_NOT_FOUND"
    );
  });

  it("is titled with its row's name, at its own address", async () => {
    await expect(generateMetadata(at("change-end-date"))).resolves.toEqual(
      expect.objectContaining({
        title: "Change when proxy TDH ends",
        canonicalPath: "/transactions/do/change-end-date",
      })
    );
  });

  it("takes the Transactions page's title for a slug with no screen", async () => {
    for (const slug of ["release-handle", "send"]) {
      await expect(generateMetadata(at(slug))).resolves.toEqual(
        expect.objectContaining({
          title: "Transactions",
          canonicalPath: "/transactions",
        })
      );
    }
  });
});
