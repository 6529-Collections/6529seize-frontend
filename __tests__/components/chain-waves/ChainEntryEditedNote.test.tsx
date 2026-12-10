import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainEntryEditedNote from "@/components/chain-waves/ChainEntryEditedNote";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { readEntryVersions } from "@/lib/chain-waves/entryGateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import { followInBlock } from "@/lib/chain-waves/inBlockWatch";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getState: jest.fn() },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getEntry: jest.fn(), getVoterVotes: jest.fn() },
}));
type Listener = (
  record: InBlockRecord,
  previous: InBlockRecord["phase"],
  local: boolean,
  wasRefused: boolean
) => void;
// Who hears the moves of this browser's writes: each test tells them.
const mockListeners = new Set<Listener>();
// Who hears the list of followed writes change, and the list they read.
// A write final already when it returned goes through the real watch.
const mockChangeListeners = new Set<() => void>();
let mockFollowed: readonly InBlockRecord[] = [];
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  ...jest.requireActual("@/lib/chain-waves/inBlockWatch"),
  subscribeInBlock: (listener: Listener) => {
    mockListeners.add(listener);
    return () => {
      mockListeners.delete(listener);
    };
  },
  subscribeInBlockChanges: (listener: () => void) => {
    mockChangeListeners.add(listener);
    return () => {
      mockChangeListeners.delete(listener);
    };
  },
  followedInBlock: () => mockFollowed,
}));

const DECISION: Hex = `0x${"d1".repeat(32)}`;
const OTHER_DECISION: Hex = `0x${"d2".repeat(32)}`;
const AUTHOR: Hex = `0x${"a1".repeat(32)}`;
const OTHER_AUTHOR: Hex = `0x${"a2".repeat(32)}`;
const VIEWER: Hex = `0x${"11".repeat(32)}`;
const E: Hex = `0x${"e0".repeat(32)}`;
const E1: Hex = `0x${"e1".repeat(32)}`;
const E2: Hex = `0x${"e2".repeat(32)}`;
const OTHER_OBJECT =
  "The 6529 Network gateway answered for a different object. Nothing was signed.";

const getEntry = wavesGateway.getEntry as jest.Mock;
const getVoterVotes = wavesGateway.getVoterVotes as jest.Mock;
const getState = chainGateway.getState as jest.Mock;

const entry = (entryId: Hex, status: string) => ({
  entryId,
  decisionId: DECISION,
  author: AUTHOR,
  version: 1,
  status,
  origin: "native",
  createdMs: 1_796_400_000_000,
});

/**
 * e edited to e', and e' to e'': the chain's EntryEditedTo records. `last`
 * changes what the gateway says of e''.
 */
const editedTwice = (last: Record<string, unknown> = {}) => {
  const entries: Record<string, unknown> = {
    [E]: entry(E, "edited"),
    [E1]: entry(E1, "edited"),
    [E2]: { ...entry(E2, "active"), ...last },
  };
  const editedTo: Record<string, Hex> = { [E]: E1, [E1]: E2 };
  getEntry.mockImplementation(async (id: string) => entries[id] ?? null);
  getState.mockImplementation(async (key: string) => {
    const next = editedTo[`0x${key.slice(6)}`];
    return { key, value: null, valueFields: next ? { next } : null };
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
  mockChangeListeners.clear();
  mockFollowed = [];
});

describe("an edited entry's versions", () => {
  it("follows e to e' to e'' from the drop's id, and lists the versions an edit replaced", async () => {
    editedTwice();
    const versions = await readEntryVersions(E);
    expect(versions.first.entryId).toBe(E);
    expect(versions.latest.entryId).toBe(E2);
    expect(versions.edited).toEqual([E, E1]);
    expect(getState).toHaveBeenCalledWith(`0x0617${E.slice(2)}`, undefined);
    expect(getState).toHaveBeenCalledWith(`0x0617${E1.slice(2)}`, undefined);
    expect(getState).toHaveBeenCalledWith(`0x0617${E2.slice(2)}`, undefined);
  });

  it("reads nothing more for an entry never edited", async () => {
    getEntry.mockResolvedValue(entry(E, "active"));
    const versions = await readEntryVersions(E);
    expect(versions.latest.entryId).toBe(E);
    expect(versions.edited).toEqual([]);
    expect(getState).not.toHaveBeenCalled();
  });

  it("stops at records that lead back to a version already read", async () => {
    getEntry.mockImplementation(async (id: string) =>
      entry(id as Hex, "edited")
    );
    getState.mockImplementation(async (key: string) => ({
      key,
      value: null,
      valueFields: { next: key.endsWith(E.slice(2)) ? E1 : E },
    }));
    await expect(readEntryVersions(E)).rejects.toThrow(
      "This entry's versions couldn't be read from the 6529 Network."
    );
  });

  it("takes a latest version whose decision and author differ only in letter case", async () => {
    editedTwice({
      decisionId: DECISION.toUpperCase().replace("0X", "0x"),
      author: AUTHOR.toUpperCase().replace("0X", "0x"),
    });
    const versions = await readEntryVersions(E);
    expect(versions.latest.entryId).toBe(E2);
    expect(versions.edited).toEqual([E, E1]);
  });

  it("refuses a latest version in another decision", async () => {
    editedTwice({ decisionId: OTHER_DECISION });
    await expect(readEntryVersions(E)).rejects.toMatchObject({
      reason: "draft_mismatch",
      message: OTHER_OBJECT,
    });
  });

  it("refuses a latest version by another author", async () => {
    editedTwice({ author: OTHER_AUTHOR });
    await expect(readEntryVersions(E)).rejects.toMatchObject({
      reason: "draft_mismatch",
      message: OTHER_OBJECT,
    });
  });

  it("asks to try again when another edit replaced the latest version between the reads", async () => {
    // No record led on from e'' when it was read, but the entry read next
    // says an edit has replaced it since.
    editedTwice({ status: "edited" });
    await expect(readEntryVersions(E)).rejects.toMatchObject({
      reason: "rejected",
      message: "This entry was just edited. Try again in a moment.",
    });
  });
});

describe("the Edited record", () => {
  const renderNote = async (edited: readonly Hex[]) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={client}>
        <ChainEntryEditedNote
          decisionId={DECISION}
          edited={edited}
          viewer={VIEWER}
        />
      </QueryClientProvider>
    );
  };

  /** A write of this browser that moved, as the in-block watch tells it. */
  const moved = (
    primaryType: string,
    phase: InBlockRecord["phase"],
    resultName: string | null = null
  ): InBlockRecord => ({
    txId: `0x${"7e".repeat(32)}`,
    primaryType,
    expiresAt: 0,
    height: 100,
    block: null,
    phase,
    resultName,
    scope: null,
    amount: null,
    wallet: null,
    seenAt: 0,
    misses: 0,
    lapses: 0,
  });

  const hearMove = (record: InBlockRecord, previous: InBlockRecord["phase"]) =>
    act(() => {
      for (const listener of mockListeners) {
        listener(record, previous, true, false);
      }
    });

  /** The list of followed writes changed: it is now `followed`. */
  const hearChange = (followed: readonly InBlockRecord[]) =>
    act(() => {
      mockFollowed = followed;
      for (const listener of mockChangeListeners) {
        listener();
      }
    });

  /** Lets any read again start: one would start at once. */
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

  const HUNDRED_RESET =
    "This entry was edited, so your 100 votes on it were reset. You can use them again.";

  /** The viewer's votes the gateway reads: `value` on e, or none. */
  const votesOn = (value: string | null) =>
    getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VIEWER,
      votes: value === null ? [] : [{ entryId: E, value, updatedHeight: 10 }],
    });

  it("says Edited, and the votes reset on every version an edit replaced", async () => {
    editedTwice();
    getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VIEWER,
      votes: [
        { entryId: E, value: "40", updatedHeight: 10 },
        { entryId: E1, value: "60", updatedHeight: 20 },
        { entryId: E2, value: "5", updatedHeight: 30 },
      ],
    });
    const { edited } = await readEntryVersions(E);
    await renderNote(edited);
    expect(screen.getByText("Edited")).toBeInTheDocument();
    // 40 on e and 60 on e': e'', the version on screen, isn't reset.
    expect(
      await screen.findByText(
        "This entry was edited, so your 100 votes on it were reset. You can use them again."
      )
    ).toBeInTheDocument();
    expect(getVoterVotes).toHaveBeenCalledWith(
      DECISION,
      VIEWER,
      expect.anything()
    );
  });

  it("says Edited and nothing of votes to a viewer with none reset", async () => {
    getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VIEWER,
      votes: [],
    });
    await renderNote([E]);
    expect(screen.getByText("Edited")).toBeInTheDocument();
    expect(
      await screen.findByText(/changed it in the 15 minutes/)
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("reads the reset votes again once a vote from this browser is in a block", async () => {
    getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VIEWER,
      votes: [{ entryId: E, value: "100", updatedHeight: 10 }],
    });
    await renderNote([E]);
    expect(
      await screen.findByText(
        "This entry was edited, so your 100 votes on it were reset. You can use them again."
      )
    ).toBeInTheDocument();
    await waitFor(() => expect(mockListeners.size).toBe(1));
    // The new vote's walk released them: the viewer's votes no longer
    // have them.
    getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VIEWER,
      votes: [],
    });
    hearMove(moved("VoteSet", "in_block"), "waiting");
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(getVoterVotes).toHaveBeenCalledTimes(2);
  });

  it("reads nothing again for a write that isn't a vote, or a vote a block refused", async () => {
    getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VIEWER,
      votes: [],
    });
    await renderNote([E]);
    await waitFor(() => expect(mockListeners.size).toBe(1));
    hearMove(moved("SubmissionCreate", "final"), "in_block");
    hearMove(moved("VoteSet", "in_block", "OVER_CREDIT"), "waiting");
    // A read again would start at once; wait a moment all the same.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getVoterVotes).toHaveBeenCalledTimes(1);
  });

  it("reads the reset votes again when a vote first shows in a block, and once more when that block is final", async () => {
    votesOn("100");
    await renderNote([E]);
    expect(await screen.findByText(HUNDRED_RESET)).toBeInTheDocument();
    await waitFor(() => expect(mockListeners.size).toBe(1));
    votesOn(null);
    // The vote's first block adds it to the list: no phase moves.
    hearChange([moved("VoteSet", "in_block")]);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(getVoterVotes).toHaveBeenCalledTimes(2);
    // The list changes again with the vote in the same block: no read.
    hearChange([moved("VoteSet", "in_block")]);
    await settle();
    expect(getVoterVotes).toHaveBeenCalledTimes(2);
    // Its block is final: the list loses it, and the move says so. A node
    // behind the block may have answered the read before.
    hearChange([]);
    hearMove(moved("VoteSet", "final"), "in_block");
    await settle();
    expect(getVoterVotes).toHaveBeenCalledTimes(3);
  });

  it.each<[string, InBlockRecord["phase"], string | null, number]>([
    ["moves to waiting", "waiting", null, 100],
    ["moves to lapsed", "lapsed", null, 100],
    ["moves to failed", "failed", "OVER_CREDIT", 100],
    ["is refused in a later block", "in_block", "OVER_CREDIT", 101],
  ])(
    "reads the reset votes again when a vote it read for a block %s",
    async (_how, phase, resultName, height) => {
      votesOn("100");
      await renderNote([E]);
      expect(await screen.findByText(HUNDRED_RESET)).toBeInTheDocument();
      await waitFor(() => expect(mockListeners.size).toBe(1));
      // The row's move. A refusal comes in a later block (height 101).
      const left = { ...moved("VoteSet", phase, resultName), height };
      // Another vote, which it never read for a block: no read.
      const otherVote: Hex = `0x${"7d".repeat(32)}`;
      hearMove({ ...left, txId: otherVote }, "in_block");
      await settle();
      expect(getVoterVotes).toHaveBeenCalledTimes(1);
      votesOn(null);
      hearChange([moved("VoteSet", "in_block")]);
      await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
      expect(getVoterVotes).toHaveBeenCalledTimes(2);
      // The block it was read for wasn't kept, or a block refused it: the
      // head no longer holds the walk that released the reset votes.
      votesOn("100");
      hearMove(left, "in_block");
      expect(await screen.findByText(HUNDRED_RESET)).toBeInTheDocument();
      expect(getVoterVotes).toHaveBeenCalledTimes(3);
    }
  );

  it("reads the reset votes again when a vote whose block wasn't kept is back in that block", async () => {
    votesOn(null);
    await renderNote([E]);
    await waitFor(() => expect(mockListeners.size).toBe(1));
    hearChange([moved("VoteSet", "in_block")]);
    await settle();
    expect(getVoterVotes).toHaveBeenCalledTimes(2);
    hearMove(moved("VoteSet", "waiting"), "in_block");
    await settle();
    expect(getVoterVotes).toHaveBeenCalledTimes(3);
    // Nodes on either side of a new block can answer differently for a
    // moment: the block was kept after all.
    hearMove(moved("VoteSet", "in_block"), "waiting");
    await settle();
    expect(getVoterVotes).toHaveBeenCalledTimes(4);
  });

  it("reads the reset votes again for a vote that was final already when it returned", async () => {
    votesOn("100");
    await renderNote([E]);
    expect(await screen.findByText(HUNDRED_RESET)).toBeInTheDocument();
    await waitFor(() => expect(mockListeners.size).toBe(1));
    votesOn(null);
    // Through the real watch, which follows no such write.
    const voteTx: Hex = `0x${"7f".repeat(32)}`;
    const finalStatus = { status: "final", height: 120 } as const;
    act(() => {
      followInBlock(voteTx, "VoteSet", Date.now() + 60_000, finalStatus);
    });
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(getVoterVotes).toHaveBeenCalledTimes(2);
  });

  it("follows no writes for a page with no viewer", async () => {
    votesOn("100");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChainEntryEditedNote
          decisionId={DECISION}
          edited={[E]}
          viewer={null}
        />
        <ChainEntryEditedNote
          decisionId={DECISION}
          edited={[E]}
          viewer={VIEWER}
        />
      </QueryClientProvider>
    );
    // The note with a viewer follows them; the one without would have by now.
    await waitFor(() => expect(mockListeners.size).toBeGreaterThan(0));
    await settle();
    expect(mockListeners.size).toBe(1);
    expect(mockChangeListeners.size).toBe(1);
    expect(getVoterVotes).toHaveBeenCalledTimes(1);
  });

  it("stops following writes when it unmounts", async () => {
    votesOn(null);
    const view = await renderNote([E]);
    await waitFor(() => expect(mockListeners.size).toBe(1));
    expect(mockChangeListeners.size).toBe(1);
    view.unmount();
    expect(mockListeners.size).toBe(0);
    expect(mockChangeListeners.size).toBe(0);
  });

  it("reads the reset votes again when a vote first shows in a block before the first read returns", async () => {
    const SIXTY_RESET =
      "This entry was edited, so your 60 votes on it were reset. You can use them again.";
    votesOn("60");
    // The first read is still out when the vote's first block comes.
    let answerFirst: (votes: unknown) => void = () => undefined;
    const firstRead = new Promise((resolve) => {
      answerFirst = resolve;
    });
    getVoterVotes.mockReturnValueOnce(firstRead);
    await renderNote([E]);
    await waitFor(() => expect(mockListeners.size).toBe(1));
    expect(getVoterVotes).toHaveBeenCalledTimes(1);
    hearChange([moved("VoteSet", "in_block")]);
    // That read went out before the block: the note reads again.
    await waitFor(() => expect(getVoterVotes).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(SIXTY_RESET)).toBeInTheDocument();
    // The first read returns late, with the number from before the vote.
    answerFirst({
      decisionId: DECISION,
      voter: VIEWER,
      votes: [{ entryId: E, value: "100", updatedHeight: 10 }],
    });
    await settle();
    expect(screen.queryByText(HUNDRED_RESET)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(SIXTY_RESET);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
