// Made-up identities, wallets, handles and figures: test data only.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import type { Hex } from "viem";

import TxRecordScreen from "@/components/transactions/TxRecordScreen";
import { chainGateway, type ChainTxRead } from "@/lib/chain-identity/gateway";
import {
  keepOpRecord,
  type OpRecord,
} from "@/lib/chain-transactions/opRecords";

/**
 * Any transaction other than a transfer or a claim has one shared
 * record: what it did in one sentence, by the identity's handle; the
 * chain's state, block and fee; then each value it was signed with,
 * under a plain name. From what this browser kept, from the chain's own
 * read of the transaction where the node gives what was signed, or, with
 * neither, its kind alone.
 */

jest.mock("@/components/transactions/useTxBase", () => ({
  ...jest.requireActual("@/components/transactions/useTxBase"),
  useTxBase: () => ({
    open: true,
    ops: {
      data: {
        schemas: jest
          .requireActual("@/lib/chain-transactions/opSchema")
          .opSchemasOf(
            jest.requireActual("@/tests/support/chainOps").CHAIN_OPS
          ),
      },
    },
  }),
  useTxRecords: () => [],
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/device-signing/useMinuteClock", () => ({
  useMinuteClock: () => Date.UTC(2026, 11, 11, 12, 0),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    readTx: jest.fn(),
    getIdentityByWallet: jest.fn(),
    getIdentity: jest.fn(),
  },
}));

const readTx = chainGateway.readTx as jest.Mock;
const byWallet = chainGateway.getIdentityByWallet as jest.Mock;
const byId = chainGateway.getIdentity as jest.Mock;

const TX_ID: Hex = `0x${"7c".repeat(32)}`;
const ALICE: Hex = `0x${"a1".repeat(32)}`;
const BOB: Hex = `0x${"b2".repeat(32)}`;
const WALLET: Hex = `0x${"c3".repeat(20)}`;
const HEIGHTS = {
  headHeight: 59_010,
  finalizedHeight: 59_005,
  finalizedTime: null,
};

const chainRead = (
  status: string,
  opType: number,
  extra: Record<string, unknown> = {}
): ChainTxRead =>
  ({
    tx: {
      status,
      final: status === "final",
      height: 59_000,
      block: `0x${"0b".repeat(32)}`,
      opType,
      result: {
        code: "0x0000",
        name: "OK",
        detail: 0,
        feePaid: "410000000000000",
        ruUsed: 41_000,
      },
      ...extra,
    },
    heights: HEIGHTS,
  }) as unknown as ChainTxRead;

const KEPT: OpRecord = {
  txId: TX_ID,
  kind: "op",
  op: "RATING_SET",
  opType: 0x0701,
  opVersion: 1,
  from: WALLET,
  principal: ALICE,
  body: {
    matter: 1,
    targetKind: 1,
    target: BOB,
    category: `0x${"0e".repeat(32)}`,
    categoryName: "Art",
    value: "500",
    priorVersion: "0",
  },
  feeMost: "2250000000000000",
  signedAt: Date.UTC(2026, 11, 11, 11, 59),
  expiresAt: Date.UTC(2026, 11, 11, 12, 59),
};

function renderRecord() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TxRecordScreen txId={TX_ID} />
    </QueryClientProvider>
  );
}

const sentence = () =>
  document.querySelector("[data-sentence]") as HTMLElement | null;

beforeEach(() => {
  window.localStorage.clear();
  readTx.mockReset();
  byWallet.mockReset().mockResolvedValue(null);
  byId
    .mockReset()
    .mockImplementation(async (id: string) =>
      id === ALICE
        ? { handle: "brightmoss" }
        : id === BOB
          ? { handle: "quietharbor" }
          : null
    );
});

describe("a record this browser kept", () => {
  it("says what it did by the identity's handle, then the chain's part, then what it was signed with", async () => {
    keepOpRecord(KEPT);
    readTx.mockResolvedValue(chainRead("final", 0x0701));
    renderRecord();

    await screen.findByText("It's final.");
    await screen.findAllByRole("link", { name: "@quietharbor" });
    expect(sentence()?.textContent).toBe(
      "@brightmoss rated @quietharbor 500 REP for Art."
    );
    expect(sentence()?.dataset["sentence"]).toBe("done");
    const chain = document.querySelector("[data-chain]") as HTMLElement;
    const what = document.querySelector("[data-what]") as HTMLElement;
    expect(within(chain).getByText("Rating")).toBeInTheDocument();
    expect(within(chain).getByText("0.00041 $fake6529")).toBeInTheDocument();
    expect(
      (sentence() as Node).compareDocumentPosition(chain) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      chain.compareDocumentPosition(what) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const facts = within(what);
    expect(facts.getByText("Signed by")).toBeInTheDocument();
    expect(facts.getByText("REP category")).toBeInTheDocument();
    expect(facts.getByText("Art")).toBeInTheDocument();
    expect(facts.getByText("+500")).toBeInTheDocument();
    expect(facts.getByText("At most 0.00225 $fake6529")).toBeInTheDocument();
    expect(facts.queryByText(/priorVersion|Prior/)).not.toBeInTheDocument();
    // The node gave no row, so the values are this browser's own copy.
    expect(
      facts.getByText("This browser kept what it was signed with.")
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "@brightmoss" })) {
      expect(link).toHaveAttribute("href", "/brightmoss");
    }
  });

  it("says it asked while no block holds it, with words that move no money", async () => {
    keepOpRecord(KEPT);
    readTx.mockResolvedValue({ tx: null, heights: HEIGHTS });
    renderRecord();

    expect(
      await screen.findByText(
        /If no block takes it by Dec 11, 2026, 12:59 PM UTC, it expires: nothing changes and no fee is paid\./
      )
    ).toBeInTheDocument();
    await screen.findAllByRole("link", { name: "@quietharbor" });
    expect(sentence()?.textContent).toBe(
      "@brightmoss asked to rate @quietharbor 500 REP for Art."
    );
    expect(screen.queryByText(/nothing is sent/)).not.toBeInTheDocument();
  });

  it("says why the chain refused it, in words", async () => {
    keepOpRecord(KEPT);
    readTx.mockResolvedValue(
      chainRead("failed", 0x0701, {
        result: {
          code: "0x2702",
          name: "OVER_RATING_BUDGET",
          detail: 0,
          feePaid: "410000000000000",
        },
      })
    );
    renderRecord();

    expect(
      await screen.findByText(
        "That's more than the rater's TDH allows it to give."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "It failed in its block. Only its fee was paid; nothing else changed."
      )
    ).toBeInTheDocument();
    await screen.findAllByRole("link", { name: "@quietharbor" });
    expect(sentence()?.textContent).toBe(
      "@brightmoss tried to rate @quietharbor 500 REP for Art."
    );
  });
});

describe("a record from the chain alone", () => {
  it("says its kind, and nothing of what it was signed with", async () => {
    readTx.mockResolvedValue(chainRead("final", 0x0103));
    renderRecord();

    await screen.findByText("It's final.");
    expect(sentence()?.textContent).toBe("Someone claimed a handle.");
    expect(
      within(document.querySelector("[data-chain]") as HTMLElement).getByText(
        "Handle"
      )
    ).toBeInTheDocument();
    // No row and nothing kept here: no section, and no word of a browser.
    expect(document.querySelector("[data-what]")).toBeNull();
    expect(screen.queryByText(/browser/)).not.toBeInTheDocument();
  });

  it("says this browser kept the values only where it kept them", async () => {
    keepOpRecord({ ...KEPT, txId: `0x${"9d".repeat(32)}` });
    readTx.mockResolvedValue(chainRead("final", 0x0701));
    renderRecord();

    await screen.findByText("It's final.");
    expect(sentence()?.textContent).toBe("Someone gave a rating.");
    expect(screen.queryByText(/browser/)).not.toBeInTheDocument();
  });

  it("reads who and what from the chain's row where the node gives it", async () => {
    readTx.mockResolvedValue(
      chainRead("in_block", 0x0103, {
        row: {
          name: "HANDLE_CLAIM",
          opVersion: 1,
          op: { handle: "brightmoss2", expectedCurrent: "brightmoss" },
          signer: { keyType: 1, address: WALLET },
          principal: ALICE,
        },
      })
    );
    renderRecord();

    await screen.findAllByRole("link", { name: "@brightmoss" });
    expect(sentence()?.textContent).toBe(
      "@brightmoss changed its handle from @brightmoss to @brightmoss2."
    );
    expect(screen.getByText("Handle before")).toBeInTheDocument();
    expect(screen.queryByText(/browser/)).not.toBeInTheDocument();
  });

  it("reads again while a busy node gives the row without what was signed", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      const row = (op: Record<string, unknown> | null) =>
        chainRead("final", 0x0103, {
          row: {
            name: "HANDLE_CLAIM",
            opVersion: op === null ? null : 1,
            op,
            signer: { keyType: null, address: op === null ? null : WALLET },
            principal: ALICE,
          },
        });
      readTx
        .mockResolvedValueOnce(row(null))
        .mockResolvedValue(
          row({ handle: "brightmoss2", expectedCurrent: "brightmoss" })
        );
      renderRecord();

      await screen.findByText("It's final.");
      expect(readTx).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText("Its details are on their way from the network.")
      ).toBeInTheDocument();
      expect(screen.queryByText(/browser/)).not.toBeInTheDocument();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000);
      });
      await screen.findByText("Handle before");
      expect(readTx).toHaveBeenCalledTimes(2);
      expect(sentence()?.textContent).toBe(
        "@brightmoss changed its handle from @brightmoss to @brightmoss2."
      );
      // With the body in hand, a final transaction is read no more.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(readTx).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("says the details didn't arrive after a few reads, and reads again on Try again", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      const bare = chainRead("final", 0x0103, {
        row: {
          name: "HANDLE_CLAIM",
          opVersion: null,
          op: null,
          signer: { keyType: null, address: null },
          principal: ALICE,
        },
      });
      readTx.mockResolvedValue(bare);
      renderRecord();

      await screen.findByText("It's final.");
      for (let i = 0; i < 8; i += 1) {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5_000);
        });
      }
      // Six reads in all, then it stops and says so.
      expect(readTx).toHaveBeenCalledTimes(6);
      expect(
        await screen.findByText(
          "Its details didn't arrive from the network. Try again in a moment."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/browser/)).not.toBeInTheDocument();
      expect(sentence()?.textContent).toBe("@brightmoss claimed a handle.");

      readTx.mockResolvedValue(
        chainRead("final", 0x0103, {
          row: {
            name: "HANDLE_CLAIM",
            opVersion: 1,
            op: { handle: "brightmoss2", expectedCurrent: "brightmoss" },
            signer: { keyType: 1, address: WALLET },
            principal: ALICE,
          },
        })
      );
      await act(async () => {
        screen.getByRole("button", { name: "Try again" }).click();
        await jest.advanceTimersByTimeAsync(0);
      });
      await screen.findByText("Handle before");
      expect(readTx).toHaveBeenCalledTimes(7);
      expect(
        screen.queryByRole("button", { name: "Try again" })
      ).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("re-reads a row without its details from when it comes, however long the block took", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      readTx.mockResolvedValue(chainRead("pending", 0x0103));
      renderRecord();
      // It waits for its block over more reads than the re-reads allow.
      for (let i = 0; i < 8; i += 1) {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5_000);
        });
      }
      const waiting = readTx.mock.calls.length;
      expect(waiting).toBeGreaterThan(6);

      readTx.mockResolvedValue(
        chainRead("final", 0x0103, {
          row: {
            name: "HANDLE_CLAIM",
            opVersion: null,
            op: null,
            signer: { keyType: null, address: null },
            principal: ALICE,
          },
        })
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000);
      });
      expect(
        await screen.findByText(
          "Its details are on their way from the network."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/didn't arrive/)).not.toBeInTheDocument();

      for (let i = 0; i < 8; i += 1) {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5_000);
        });
      }
      // Six reads of the row without its details, then it says so.
      expect(readTx).toHaveBeenCalledTimes(waiting + 6);
      expect(
        await screen.findByText(
          "Its details didn't arrive from the network. Try again in a moment."
        )
      ).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  describe("counts the re-reads afresh", () => {
    const bare = chainRead("final", 0x0103, {
      row: {
        name: "HANDLE_CLAIM",
        opVersion: null,
        op: null,
        signer: { keyType: null, address: null },
        principal: ALICE,
      },
    });
    const ON_THEIR_WAY = "Its details are on their way from the network.";
    const DIDNT_ARRIVE =
      "Its details didn't arrive from the network. Try again in a moment.";
    const tick = () =>
      act(async () => {
        await jest.advanceTimersByTimeAsync(5_000);
      });
    const screenFor = (txId: Hex, client: QueryClient) => (
      <QueryClientProvider client={client}>
        <TxRecordScreen txId={txId} />
      </QueryClientProvider>
    );
    const newClient = () =>
      new QueryClient({ defaultOptions: { queries: { retry: false } } });

    it("after a read that found no transaction", async () => {
      jest.useFakeTimers({ advanceTimers: true });
      try {
        // Three reads without the details, then one that finds no
        // transaction, then the details are missing again.
        readTx
          .mockResolvedValueOnce(bare)
          .mockResolvedValueOnce(bare)
          .mockResolvedValueOnce(bare)
          .mockResolvedValueOnce({ tx: null, heights: HEIGHTS })
          .mockResolvedValue(bare);
        const client = newClient();
        render(screenFor(TX_ID, client));
        for (let i = 0; i < 3; i += 1) {
          await tick();
        }
        expect(await screen.findByText(/node did not find/)).toBeInTheDocument();
        expect(readTx).toHaveBeenCalledTimes(4);
        expect(screen.queryByText(ON_THEIR_WAY)).not.toBeInTheDocument();

        // The same page now asks again after a missing transaction.
        await tick();
        expect(await screen.findByText(ON_THEIR_WAY)).toBeInTheDocument();
        expect(readTx).toHaveBeenCalledTimes(5);
        for (let i = 0; i < 8; i += 1) {
          await tick();
        }
        // Six reads from the one after the transaction was missing.
        expect(readTx).toHaveBeenCalledTimes(4 + 6);
        expect(await screen.findByText(DIDNT_ARRIVE)).toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    });

    it("for a transaction opened again on the same screen while another's count is kept", async () => {
      jest.useFakeTimers({ advanceTimers: true });
      try {
        const other: Hex = `0x${"8d".repeat(32)}`;
        let waiting = true;
        readTx.mockImplementation(async (txId: Hex) =>
          txId === TX_ID && waiting ? chainRead("pending", 0x0103) : bare
        );
        const readsOf = (txId: Hex) =>
          readTx.mock.calls.filter(([read]) => read === txId).length;
        const client = newClient();
        // The other first: two reads without its details.
        const view = render(screenFor(other, client));
        await tick();
        expect(await screen.findByText(ON_THEIR_WAY)).toBeInTheDocument();
        expect(readsOf(other)).toBe(2);

        // Then this one waits for its block over several reads and comes
        // without its details, so its count is the one kept.
        view.rerender(screenFor(TX_ID, client));
        for (let i = 0; i < 8; i += 1) {
          await tick();
        }
        waiting = false;
        await tick();
        expect(await screen.findByText(ON_THEIR_WAY)).toBeInTheDocument();

        // Back to the other, whose last read is still at hand: it reads
        // again until six in a row lacked its details, counting that one.
        view.rerender(screenFor(other, client));
        expect(screen.getByText(ON_THEIR_WAY)).toBeInTheDocument();
        for (let i = 0; i < 8; i += 1) {
          await tick();
        }
        expect(readsOf(other)).toBe(2 + 5);
        expect(await screen.findByText(DIDNT_ARRIVE)).toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it("says a record only validators send is sent by validators", async () => {
    readTx.mockResolvedValue(chainRead("final", 0x0c01));
    renderRecord();

    expect(await screen.findByText("Sent by validators")).toBeInTheDocument();
    expect(sentence()?.textContent).toBe("A validator joined the validators.");
    expect(screen.queryByText(/browser/)).not.toBeInTheDocument();
  });

  it("says validators' software usually sends an Ethereum proof, and names the wallet that did", async () => {
    readTx.mockResolvedValue(
      chainRead("final", 0x0d02, {
        row: {
          name: "EXTERNAL_INPUT_SUBMIT",
          opVersion: 1,
          op: { trie: 1, number: "21000000" },
          signer: { keyType: 1, address: WALLET },
          principal: null,
        },
      })
    );
    renderRecord();

    expect(
      await screen.findByText("Usually sent by validators' software")
    ).toBeInTheDocument();
    expect(screen.queryByText(/Only validators/)).not.toBeInTheDocument();
    expect(sentence()?.textContent).toBe(
      "0xc3c3c3…c3c3c3 proved a piece of Ethereum data."
    );
    expect(sentence()?.textContent).not.toMatch(/A validator/);
  });

  it.each([
    [
      "values of the wrong shape",
      {
        handle: { nested: 1 },
        expectedCurrent: "9".repeat(79),
      },
    ],
    ["a body that is a list", ["brightmoss2"]],
    ["a body that is text", "brightmoss2"],
  ])("shows a row with %s without breaking or a raw key", async (_, op) => {
    readTx.mockResolvedValue(
      chainRead("final", 0x0103, {
        row: {
          name: "HANDLE_CLAIM",
          opVersion: 1,
          op,
          signer: null,
          principal: 7,
          variant: 3,
        },
      })
    );
    renderRecord();

    await screen.findByText("It's final.");
    expect(sentence()?.textContent).toBe("Someone claimed a handle.");
    const main = document.body.textContent ?? "";
    expect(main).not.toMatch(/transactions\.|undefined|NaN|\[object/);
  });

  it("follows a failed transaction until its block is final", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      keepOpRecord(KEPT);
      const failed = (final: boolean): ChainTxRead =>
        ({
          ...chainRead("failed", 0x0701, {
            final,
            result: {
              code: "0x2702",
              name: "OVER_RATING_BUDGET",
              detail: 0,
              feePaid: "410000000000000",
            },
          }),
          // A height on its own cannot confirm a particular block.
          heights: { ...HEIGHTS, finalizedHeight: 59_000 },
        }) as ChainTxRead;
      readTx
        .mockResolvedValueOnce(failed(false))
        .mockResolvedValue(failed(true));
      renderRecord();

      expect(
        await screen.findByText("That becomes final in about 10 minutes.")
      ).toBeInTheDocument();
      expect(readTx).toHaveBeenCalledTimes(1);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000);
      });
      expect(readTx).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByText("That becomes final in about 10 minutes.")
      ).not.toBeInTheDocument();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(readTx).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});
