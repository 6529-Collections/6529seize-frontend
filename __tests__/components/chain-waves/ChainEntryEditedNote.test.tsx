import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { Hex } from "viem";
import ChainEntryEditedNote from "@/components/chain-waves/ChainEntryEditedNote";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { readEntryVersions } from "@/lib/chain-waves/entryGateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";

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

const DECISION: Hex = `0x${"d1".repeat(32)}`;
const VIEWER: Hex = `0x${"11".repeat(32)}`;
const E: Hex = `0x${"e0".repeat(32)}`;
const E1: Hex = `0x${"e1".repeat(32)}`;
const E2: Hex = `0x${"e2".repeat(32)}`;

const getEntry = wavesGateway.getEntry as jest.Mock;
const getVoterVotes = wavesGateway.getVoterVotes as jest.Mock;
const getState = chainGateway.getState as jest.Mock;

const entry = (entryId: Hex, status: string) => ({
  entryId,
  decisionId: DECISION,
  author: VIEWER,
  version: 1,
  status,
  origin: "native",
  createdMs: 1_796_400_000_000,
});

/** e edited to e', and e' to e'': the chain's EntryEditedTo records. */
const editedTwice = () => {
  const entries: Record<string, unknown> = {
    [E]: entry(E, "edited"),
    [E1]: entry(E1, "edited"),
    [E2]: entry(E2, "active"),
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
});

describe("the Edited record", () => {
  const renderNote = async (edited: readonly Hex[]) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ChainEntryEditedNote
          decisionId={DECISION}
          edited={edited}
          viewer={VIEWER}
        />
      </QueryClientProvider>
    );
  };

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
});
