import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainEntryEditPanel from "@/components/chain-waves/ChainEntryEditPanel";
import { EDIT_WORDS } from "@/components/chain-waves/chainEntryEditWords";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  assertInSubmitGroup,
  readEntryVersions,
} from "@/lib/chain-waves/entryGateway";
import {
  buildEntryManifest,
  entryManifestDocument,
} from "@/lib/chain-waves/entryManifest";
import { wavesGateway } from "@/lib/chain-waves/gateway";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => false,
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getDoc: jest.fn(), getIdentityByWallet: jest.fn() },
}));
jest.mock("@/lib/chain-waves/entryGateway", () => ({
  readEntryVersions: jest.fn(),
  assertInSubmitGroup: jest.fn(),
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getDecision: jest.fn() },
}));
jest.mock("@/components/chain-waves/useChainViewer", () => ({
  useChainViewer: () => mockViewerWallet,
}));
jest.mock("@/components/chain-waves/useEntryEditMinutes", () => ({
  useEntryEditMinutes: () => 9,
}));
jest.mock("@/components/chain-waves/entryEditForm", () => ({
  entryEditFormOf: () => "competition",
}));
jest.mock("@/components/chain-waves/ChainEntryEditedNote", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/hooks/competitions/useCompetitionDrop", () => ({
  useCompetitionDrop: () => ({
    competition_context: { data: { competition: { id: "competition-1" } } },
  }),
}));
jest.mock("@/hooks/useWaveData", () => ({
  useWaveData: () => ({ data: { id: "wave-1" } }),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionHub: () => ({ data: {} }),
}));
jest.mock("@/contexts/CompetitionContext", () => ({
  CompetitionProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => ({
  __esModule: true,
  default: () => null,
}));
// The form the panel opens, showing the version it was filled from.
jest.mock("@/components/competitions/CompetitionEntryForm", () => ({
  __esModule: true,
  default: ({ edit }: { edit: { openedOn: string } }) => (
    <p>Edit form from {edit.openedOn}</p>
  ),
}));

const E: Hex = `0x${"e0".repeat(32)}`;
const E1: Hex = `0x${"e1".repeat(32)}`;
const AUTHOR: Hex = `0x${"11".repeat(32)}`;

const DECISION: Hex = `0x${"d1".repeat(32)}`;

const getDoc = chainGateway.getDoc as jest.Mock;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const getDecision = wavesGateway.getDecision as jest.Mock;
const versionsOf = readEntryVersions as jest.Mock;
const inSubmitGroup = assertInSubmitGroup as jest.Mock;
// The connected wallet the panel reads the viewer from; none by default.
let mockViewerWallet: string | null = null;

/** An entry's content as a version stores it: the create-drop fields. */
const fieldsWith = (title: string) => ({
  title,
  parts: [
    {
      content: "My entry",
      media: [{ url: "https://media.example/art.png", mime_type: "image/png" }],
      attachments: [{ attachment_id: "file-1" }],
    },
  ],
  metadata: [
    { data_key: "artist", data_value: "Alice" },
    { data_key: "year", data_value: "2026" },
  ],
});

/** A version's manifest as the document store keeps it, and its CID. */
const stored = (title: string) =>
  entryManifestDocument(
    buildEntryManifest({
      nonceWord: `0x${"ab".repeat(16)}${"00".repeat(16)}`,
      decisionId: `0x${"d1".repeat(32)}`,
      waveId: `0x${"a1".repeat(32)}`,
      author: AUTHOR,
      createdAt: 1_796_400_000_000,
      fields: fieldsWith(title),
      consent: null,
    })
  );

const chainEntry = (entryId: Hex, status: string, contentCid?: Hex) => ({
  entryId,
  decisionId: `0x${"d1".repeat(32)}`,
  author: AUTHOR,
  version: 1,
  status,
  total: "0",
  origin: "native",
  createdMs: 1_796_400_000_000,
  ...(contentCid === undefined ? {} : { contentCid }),
});

/** The drop as 6529.io shows it, with this title. */
const dropShowing = (title: string) =>
  ({
    id: E,
    wave: { id: "wave-1" },
    title,
    parts: [
      {
        part_id: 1,
        content: "My entry",
        media: [{ url: "https://media.example/art.png", mime_type: "image/png" }],
        attachments: [
          {
            attachment_id: "file-1",
            file_name: "notes.pdf",
            mime_type: "application/pdf",
          },
        ],
        quoted_drop: null,
      },
    ],
    // The same rows in another order, with what 6529.io adds to them.
    metadata: [
      { data_key: "year", data_value: "2026" },
      { data_key: "artist", data_value: "Alice", resolved_profile: null },
    ],
  }) as never;

/** e edited to e', whose stored content has this title. */
const editedOnce = (latestTitle: string) => {
  const document = stored(latestTitle);
  versionsOf.mockResolvedValue({
    first: chainEntry(E, "edited"),
    latest: chainEntry(E1, "active", document.contentCid),
    edited: [E],
  });
  return document;
};

const renderPanel = (drop: never) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ChainEntryEditPanel drop={drop} ruleVersion={16} isAuthor />
    </QueryClientProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockViewerWallet = null;
  getDecision.mockResolvedValue(null);
  inSubmitGroup.mockResolvedValue(undefined);
});

/** The author signed in, with the entry's decision read. */
const signedInAuthor = () => {
  mockViewerWallet = `0x${"aa".repeat(20)}`;
  identityByWallet.mockResolvedValue({ principalId: AUTHOR });
  getDecision.mockResolvedValue({ decisionId: DECISION, status: "published" });
  versionsOf.mockResolvedValue({
    first: chainEntry(E, "active"),
    latest: chainEntry(E, "active"),
    edited: [],
  });
};

describe("ChainEntryEditPanel", () => {
  it("a second edit before the drop updates: Edit waits while the drop shows the version before it", async () => {
    const document = editedOnce("The second title");
    getDoc.mockResolvedValue(document.bytes);
    renderPanel(dropShowing("The first title"));
    expect(await screen.findByText(EDIT_WORDS.behind)).toBeInTheDocument();
    expect(getDoc).toHaveBeenCalledWith(document.contentCid, expect.anything());
    expect(
      screen.queryByRole("button", { name: EDIT_WORDS.action })
    ).not.toBeInTheDocument();
  });

  it("offers Edit again once the drop shows the latest version, filled from it", async () => {
    const document = editedOnce("The second title");
    getDoc.mockResolvedValue(document.bytes);
    renderPanel(dropShowing("The second title"));
    fireEvent.click(
      await screen.findByRole("button", { name: EDIT_WORDS.action })
    );
    expect(screen.getByText(`Edit form from ${E1}`)).toBeInTheDocument();
    expect(screen.queryByText(EDIT_WORDS.behind)).not.toBeInTheDocument();
  });

  it("offers Edit on an entry never edited without reading its content", async () => {
    versionsOf.mockResolvedValue({
      first: chainEntry(E, "active"),
      latest: chainEntry(E, "active"),
      edited: [],
    });
    renderPanel(dropShowing("The first title"));
    fireEvent.click(
      await screen.findByRole("button", { name: EDIT_WORDS.action })
    );
    expect(screen.getByText(`Edit form from ${E}`)).toBeInTheDocument();
    expect(getDoc).not.toHaveBeenCalled();
  });

  it("holds Edit when the gateway answers with other bytes than the latest version's", async () => {
    editedOnce("The second title");
    // Bytes of other content: they don't hash to the version's CID.
    getDoc.mockResolvedValue(stored("The first title").bytes);
    renderPanel(dropShowing("The first title"));
    expect(await screen.findByText(EDIT_WORDS.unread)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: EDIT_WORDS.action })
      ).not.toBeInTheDocument()
    );
  });

  it("holds Edit, saying why, for an author no longer in the group that can enter", async () => {
    signedInAuthor();
    inSubmitGroup.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "You aren't in the group that can enter this decision."
      )
    );
    renderPanel(dropShowing("The first title"));
    expect(await screen.findByText(EDIT_WORDS.notInGroup)).toBeInTheDocument();
    expect(inSubmitGroup).toHaveBeenCalledWith(
      expect.objectContaining({ decisionId: DECISION }),
      AUTHOR,
      expect.anything()
    );
    expect(
      screen.queryByRole("button", { name: EDIT_WORDS.action })
    ).not.toBeInTheDocument();
  });

  it("offers Edit once the group read says the author is in it", async () => {
    signedInAuthor();
    renderPanel(dropShowing("The first title"));
    await waitFor(() => expect(inSubmitGroup).toHaveBeenCalled());
    expect(
      await screen.findByRole("button", { name: EDIT_WORDS.action })
    ).toBeInTheDocument();
    expect(screen.queryByText(EDIT_WORDS.notInGroup)).not.toBeInTheDocument();
  });
});
