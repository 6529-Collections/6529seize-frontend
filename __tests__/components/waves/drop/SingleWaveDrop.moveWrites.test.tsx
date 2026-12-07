import React from "react";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SingleWaveDrop } from "@/components/waves/drop/SingleWaveDrop";
import WaveDropDeleteButton from "@/components/utils/button/WaveDropDeleteButton";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import {
  useWavesMoveScope,
  useWavesMoveWriteCheck,
} from "@/components/waves-move/WavesMoveScope";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { writeChainWithdrawal } from "@/lib/chain-waves/entryWriters";
import { writeChainVote } from "@/lib/chain-waves/writers";
import { deleteDrop } from "@/services/api/signed-drop-writes";
import {
  setWavesFreeze,
  clearWavesFreeze,
} from "@/__tests__/helpers/wavesFreeze";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __wavesFreeze?: object }).__wavesFreeze,
      };
    },
  };
});

const WALLET = "0x00000000000000000000000000000000000000aa";
const WAVE = "wave-moved-1";
const CHECKING =
  "This site is still checking whether this wave moved to the 6529 Network, so nothing was sent. Try again in a moment.";
const UNAVAILABLE =
  "This site couldn't check whether this wave moved to the 6529 Network, so nothing was sent. Reload the page and try again.";

const WAVE_B = "wave-moved-2";

const mockUseWaveById = jest.fn();
const mockVoteRefused = jest.fn();
const mockFetchDropCompetitionContext = jest.fn();
const mockIdentityOfWallet = jest.fn();
const mockWalletSigning = jest.fn();
const mockResolveEntry = jest.fn();
// The page's drop as the competition lookup leaves it: the test gives it,
// or the real lookup runs against a mocked decision request.
let mockRealCompetitionDrop = false;

jest.mock("@/hooks/useWaveById", () => ({
  useWaveById: (...args: unknown[]) => mockUseWaveById(...args),
}));
jest.mock("@/hooks/competitions/useCompetitionDrop", () => ({
  useCompetitionDrop: (drop: unknown, options: unknown) =>
    mockRealCompetitionDrop
      ? jest
          .requireActual("@/hooks/competitions/useCompetitionDrop")
          .useCompetitionDrop(drop, options)
      : drop,
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  ...jest.requireActual("@/hooks/competitions/useCompetitionQueries"),
  useCompetitionViewer: () => "viewer:me",
}));
jest.mock("@/services/api/competitions-api", () => ({
  ...jest.requireActual("@/services/api/competitions-api"),
  fetchDropCompetitionContext: (...args: unknown[]) =>
    mockFetchDropCompetitionContext(...args),
}));
jest.mock("@/lib/chain-waves/entryWriters", () => ({
  ...jest.requireActual("@/lib/chain-waves/entryWriters"),
  writeChainEntry: jest.fn(),
  writeChainWithdrawal: jest.fn(),
}));
// For the real withdrawal writer: the wallet's identity, the entry as the
// 6529 Network holds it, and the signer it would ask.
jest.mock("@/lib/chain-waves/signing", () => ({
  ...jest.requireActual("@/lib/chain-waves/signing"),
  identityOfWallet: (...args: unknown[]) => mockIdentityOfWallet(...args),
  walletSigning: (...args: unknown[]) => mockWalletSigning(...args),
}));
jest.mock("@/lib/chain-waves/ids", () => ({
  ...jest.requireActual("@/lib/chain-waves/ids"),
  resolveEntry: (...args: unknown[]) => mockResolveEntry(...args),
}));
jest.mock("@/lib/chain-waves/writers", () => ({
  writeChainVote: jest.fn(),
  writeChainPollBallot: jest.fn(),
  writeChainWaveRating: jest.fn(),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  ...jest.requireActual("@/lib/chain-waves/optimistic"),
  scheduleIndexRefresh: jest.fn(),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: "0x00000000000000000000000000000000000000aa" }),
}));
jest.mock("@/services/api/signed-drop-writes", () => ({
  deleteDrop: jest.fn(),
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: () => ({ processDropRemoved: jest.fn() }),
}));
jest.mock("@/components/utils/animation/CommonAnimationWrapper", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/components/utils/animation/CommonAnimationOpacity", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

/** The entry page: its move state, a vote, and its delete button. */
function MockEntryPage({ drop }: { readonly drop: any }) {
  const votes = useChainWavesWriters();
  const scope = useWavesMoveScope();
  const check = useWavesMoveWriteCheck();
  return (
    <div>
      <output data-testid="move">{`${scope}:${check}`}</output>
      <output data-testid="vote-route">{votes ? "chain" : "site"}</output>
      <button
        type="button"
        onClick={() => {
          votes
            ?.vote({ dropId: drop.id, amount: 5 })
            .catch((error: Error) => mockVoteRefused(error.message));
        }}
      >
        Vote probe
      </button>
      <WaveDropDeleteButton drop={drop} />
    </div>
  );
}

jest.mock("@/components/waves/drop/singleWaveDropRendererRegistry", () => ({
  useWaveSingleWaveDropRendererSet: () => ({ SingleWaveDrop: MockEntryPage }),
}));

const auth = {
  requestAuth: jest.fn(),
  setToast: jest.fn(),
  connectedProfile: { id: "me", handle: "me" },
  activeProfileProxy: null,
  isAuthenticated: true,
  isDirectProfileSession: true,
  fetchingProfile: false,
} as any;
const rq = { invalidateDrops: jest.fn() } as any;

const competition = (staysOnSite: boolean) => ({
  id: "decision-1",
  wave_id: WAVE,
  stays_on_site: staysOnSite,
  capabilities: [],
});

/** An entry as the v2 API gives it: its wave object doesn't say. */
const entry = (staysOnSite?: boolean): any => ({
  id: "0xe1",
  drop_type: ApiDropType.Participatory,
  author: { handle: "me" },
  wave: { id: WAVE },
  ...(staysOnSite === undefined
    ? {}
    : {
        competition_context: {
          viewer: "me",
          waveId: WAVE,
          dropId: "0xe1",
          data: { competition: competition(staysOnSite), entry: null },
        },
      }),
});

/**
 * An entry made on the 6529 Network as the v2 API gives it before its
 * decision is read: typed as chat, with its entry reference.
 */
const chatTypedEntry = (): any => ({
  id: "0xe1",
  drop_type: ApiDropType.Chat,
  author: { handle: "me" },
  wave: { id: WAVE },
  competition_entry: { competition_id: "decision-1", entry_id: "entry-1" },
});

const renderPage = (drop: any) =>
  render(<SingleWaveDrop drop={drop} onClose={jest.fn()} />, {
    wrapper: ({ children }) => (
      <AuthContext.Provider value={auth}>
        <ReactQueryWrapperContext.Provider value={rq}>
          {children}
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    ),
  });

describe("the entry page after the switch-on", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRealCompetitionDrop = false;
    // Waves moved a day ago, in a build with the chain flows on.
    const day = 24 * 60 * 60 * 1000;
    setWavesFreeze(
      new Date(Date.now() - 2 * day).toISOString(),
      new Date(Date.now() - day).toISOString()
    );
    const env = globalThis as { __wavesFreeze?: object };
    env.__wavesFreeze = {
      ...env.__wavesFreeze,
      NEXT_PUBLIC_FEATURE_CHAIN_WAVES: "true",
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test",
      NEXT_PUBLIC_CHAIN_NETWORK_ID: `0x${"ab".repeat(32)}`,
    };
    mockUseWaveById.mockReturnValue({ wave: undefined, isError: false });
    auth.requestAuth.mockResolvedValue({ success: true });
    jest.mocked(writeChainWithdrawal).mockResolvedValue(undefined);
    jest.mocked(writeChainVote).mockResolvedValue("sent");
    jest.mocked(deleteDrop).mockResolvedValue(undefined);
    jest.spyOn(globalThis.history, "back").mockImplementation(() => {});
  });

  afterEach(() => {
    clearWavesFreeze();
    jest.restoreAllMocks();
  });

  describe("in a wave that moved, by the entry's decision", () => {
    it("withdraws the entry on the 6529 Network, with no 6529.io sign-in or delete", async () => {
      const user = userEvent.setup();
      renderPage(entry(false));

      expect(screen.getByTestId("move")).toHaveTextContent("moves:known");
      // The decision says: the wave isn't read.
      expect(mockUseWaveById).toHaveBeenLastCalledWith(WAVE, {
        enabled: false,
      });
      await user.click(screen.getByRole("button", { name: "Withdraw Entry" }));
      expect(
        await screen.findByRole("dialog", { name: "Withdraw Entry" })
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      await waitFor(() =>
        expect(writeChainWithdrawal).toHaveBeenCalledWith(
          expect.anything(),
          WALLET,
          expect.objectContaining({ dropId: "0xe1" })
        )
      );
      expect(deleteDrop).not.toHaveBeenCalled();
      expect(auth.requestAuth).not.toHaveBeenCalled();
      // Once the page has acted on the withdrawal (its lists are read again
      // once the index has the block), it has said nothing of its own: the
      // withdrawal's progress toast says it is in.
      await waitFor(() => expect(scheduleIndexRefresh).toHaveBeenCalled());
      expect(auth.setToast).not.toHaveBeenCalled();
    });

    it("sends a vote to the 6529 Network", async () => {
      const user = userEvent.setup();
      renderPage(entry(false));

      expect(screen.getByTestId("vote-route")).toHaveTextContent("chain");
      await user.click(screen.getByRole("button", { name: "Vote probe" }));

      await waitFor(() =>
        expect(writeChainVote).toHaveBeenCalledWith(
          expect.anything(),
          WALLET,
          expect.objectContaining({ dropId: "0xe1", amount: 5n })
        )
      );
      expect(mockVoteRefused).not.toHaveBeenCalled();
    });
  });

  describe("the button's label and the dialog's action", () => {
    it.each([
      [
        "checking",
        { wave: undefined, isError: false },
        "Delete Drop",
        "Delete",
        false,
      ],
      [
        "unavailable",
        { wave: undefined, isError: true },
        "Delete Drop",
        "Delete",
        false,
      ],
      [
        "known and moved",
        { wave: { id: WAVE, stays_on_site: false }, isError: false },
        "Withdraw Entry",
        "Withdraw",
        true,
      ],
    ])(
      "agree while the check is %s",
      async (_check, read, label, action, withdraws) => {
        mockUseWaveById.mockReturnValue(read);
        const user = userEvent.setup();
        renderPage(entry());

        await user.click(screen.getByRole("button", { name: label }));
        await screen.findByRole("dialog", { name: label });
        await user.click(screen.getByRole("button", { name: action }));

        if (withdraws) {
          await waitFor(() =>
            expect(writeChainWithdrawal).toHaveBeenCalledWith(
              expect.anything(),
              WALLET,
              expect.objectContaining({ dropId: "0xe1" })
            )
          );
        } else {
          // The plain label never stands in front of a withdrawal: the
          // writer the page gives refuses, and nothing else is sent.
          await waitFor(() =>
            expect(auth.setToast).toHaveBeenCalledWith(
              expect.objectContaining({
                type: "error",
                title: "Couldn't delete this drop.",
              })
            )
          );
          expect(writeChainWithdrawal).not.toHaveBeenCalled();
        }
        expect(deleteDrop).not.toHaveBeenCalled();
        expect(auth.requestAuth).not.toHaveBeenCalled();
      }
    );
  });

  describe("when neither the wave object nor a decision says", () => {
    it("reads the wave first, and refuses a withdrawal until it answers", async () => {
      const user = userEvent.setup();
      const { rerender } = renderPage(entry());

      expect(mockUseWaveById).toHaveBeenLastCalledWith(WAVE, { enabled: true });
      expect(screen.getByTestId("move")).toHaveTextContent("stays:checking");
      // Until the wave answers, nothing speaks of a withdrawal.
      await user.click(screen.getByRole("button", { name: "Delete Drop" }));
      await screen.findByRole("dialog", { name: "Delete Drop" });
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await waitFor(() =>
        expect(auth.setToast).toHaveBeenCalledWith(
          expect.objectContaining({
            type: "error",
            title: "Couldn't delete this drop.",
            description: CHECKING,
          })
        )
      );
      expect(writeChainWithdrawal).not.toHaveBeenCalled();
      expect(deleteDrop).not.toHaveBeenCalled();
      expect(auth.requestAuth).not.toHaveBeenCalled();

      // The wave answers that it moved: the writes go to the 6529 Network.
      mockUseWaveById.mockReturnValue({
        wave: { id: WAVE, stays_on_site: false },
        isError: false,
      });
      rerender(<SingleWaveDrop drop={entry()} onClose={jest.fn()} />);
      expect(screen.getByTestId("move")).toHaveTextContent("moves:known");
      expect(screen.getByTestId("vote-route")).toHaveTextContent("chain");
      expect(
        screen.getByRole("button", { name: "Withdraw Entry", hidden: true })
      ).toBeInTheDocument();
    });

    it("follows a wave read that says the wave stays: 6529.io's own routes", async () => {
      mockUseWaveById.mockReturnValue({
        wave: { id: WAVE, stays_on_site: true },
        isError: false,
      });
      const user = userEvent.setup();
      renderPage(entry());

      expect(screen.getByTestId("move")).toHaveTextContent("stays:known");
      expect(screen.getByTestId("vote-route")).toHaveTextContent("site");
      await user.click(screen.getByRole("button", { name: "Delete Drop" }));
      await screen.findByRole("dialog", { name: "Delete Drop" });
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await waitFor(() =>
        expect(deleteDrop).toHaveBeenCalledWith({
          dropId: "0xe1",
          waveId: WAVE,
        })
      );
      expect(writeChainWithdrawal).not.toHaveBeenCalled();
    });

    it("refuses with a plain message, sending nothing, when the wave can't be read", async () => {
      mockUseWaveById.mockReturnValue({ wave: undefined, isError: true });
      const user = userEvent.setup();
      renderPage(entry());

      expect(screen.getByTestId("move")).toHaveTextContent("stays:unavailable");
      expect(
        screen.getByRole("button", { name: "Delete Drop" })
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Vote probe" }));

      await waitFor(() =>
        expect(mockVoteRefused).toHaveBeenCalledWith(UNAVAILABLE)
      );
      expect(writeChainVote).not.toHaveBeenCalled();
      expect(deleteDrop).not.toHaveBeenCalled();
    });

    it("doesn't take another wave's kept answer for this one", () => {
      mockUseWaveById.mockReturnValue({
        wave: { id: "another-wave", stays_on_site: false },
        isError: false,
      });
      renderPage(entry());
      expect(screen.getByTestId("move")).toHaveTextContent("stays:checking");
    });

    it("doesn't carry entry A's answer to entry B of another wave", async () => {
      const user = userEvent.setup();
      const { rerender } = renderPage(entry(false));
      expect(screen.getByTestId("move")).toHaveTextContent("moves:known");

      // Entry B's wave says nothing; the wave query still holds A's wave,
      // as its placeholder would while B's wave loads.
      mockUseWaveById.mockReturnValue({
        wave: { id: WAVE, stays_on_site: false },
        isError: false,
      });
      rerender(
        <SingleWaveDrop
          drop={{ ...entry(), id: "0xe2", wave: { id: WAVE_B } }}
          onClose={jest.fn()}
        />
      );

      expect(mockUseWaveById).toHaveBeenLastCalledWith(WAVE_B, {
        enabled: true,
      });
      expect(screen.getByTestId("move")).toHaveTextContent("stays:checking");
      await user.click(screen.getByRole("button", { name: "Vote probe" }));
      await waitFor(() =>
        expect(mockVoteRefused).toHaveBeenCalledWith(CHECKING)
      );
      expect(writeChainVote).not.toHaveBeenCalled();
    });
  });

  describe("an entry the API still types as chat, before its decision loads", () => {
    beforeEach(() => {
      mockRealCompetitionDrop = true;
    });

    it("refuses its delete while the decision loads and the wave is read, with no sign-in or 6529.io delete", async () => {
      mockFetchDropCompetitionContext.mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      renderPage(chatTypedEntry());

      await waitFor(() =>
        expect(mockFetchDropCompetitionContext).toHaveBeenCalled()
      );
      expect(screen.getByTestId("move")).toHaveTextContent("stays:checking");
      await user.click(screen.getByRole("button", { name: "Delete Drop" }));
      await screen.findByRole("dialog", { name: "Delete Drop" });
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await waitFor(() =>
        expect(auth.setToast).toHaveBeenCalledWith(
          expect.objectContaining({
            type: "error",
            title: "Couldn't delete this drop.",
            description: CHECKING,
          })
        )
      );
      expect(deleteDrop).not.toHaveBeenCalled();
      expect(auth.requestAuth).not.toHaveBeenCalled();
      expect(writeChainWithdrawal).not.toHaveBeenCalled();
    });

    it("withdraws it on the 6529 Network when its decision request failed and the wave says it moved", async () => {
      mockFetchDropCompetitionContext.mockRejectedValue(
        new Error("The decision couldn't be read.")
      );
      mockUseWaveById.mockReturnValue({
        wave: { id: WAVE, stays_on_site: false },
        isError: false,
      });
      const user = userEvent.setup();
      renderPage(chatTypedEntry());

      await waitFor(() =>
        expect(mockFetchDropCompetitionContext).toHaveBeenCalled()
      );
      expect(screen.getByTestId("move")).toHaveTextContent("moves:known");
      await user.click(screen.getByRole("button", { name: "Withdraw Entry" }));
      await screen.findByRole("dialog", { name: "Withdraw Entry" });
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      await waitFor(() =>
        expect(writeChainWithdrawal).toHaveBeenCalledWith(
          expect.anything(),
          WALLET,
          expect.objectContaining({ dropId: "0xe1" })
        )
      );
      expect(deleteDrop).not.toHaveBeenCalled();
      expect(auth.requestAuth).not.toHaveBeenCalled();
    });

    it.each(["winner", "withdrawn"] as const)(
      "refuses withdrawing a %s entry before anything is signed",
      async (status) => {
        const principal = `0x${"12".repeat(32)}`;
        mockFetchDropCompetitionContext.mockReturnValue(new Promise(() => {}));
        mockUseWaveById.mockReturnValue({
          wave: { id: WAVE, stays_on_site: false },
          isError: false,
        });
        jest
          .mocked(writeChainWithdrawal)
          .mockImplementation(
            jest.requireActual("@/lib/chain-waves/entryWriters")
              .writeChainWithdrawal
          );
        mockIdentityOfWallet.mockResolvedValue({ principalId: principal });
        mockResolveEntry.mockResolvedValue({
          entryId: `0x${"e1".repeat(32)}`,
          legacyId: null,
          decisionId: `0x${"d1".repeat(32)}`,
          author: principal,
          version: 2,
          status,
          total: "0",
        });
        const user = userEvent.setup();
        renderPage(chatTypedEntry());

        await user.click(
          screen.getByRole("button", { name: "Withdraw Entry" })
        );
        await screen.findByRole("dialog", { name: "Withdraw Entry" });
        await user.click(screen.getByRole("button", { name: "Withdraw" }));

        await waitFor(() =>
          expect(auth.setToast).toHaveBeenCalledWith(
            expect.objectContaining({
              type: "error",
              title: "Couldn't withdraw this entry.",
              description:
                "This entry is no longer in the running, so it can't be withdrawn.",
            })
          )
        );
        expect(mockResolveEntry).toHaveBeenCalled();
        expect(mockWalletSigning).not.toHaveBeenCalled();
        expect(deleteDrop).not.toHaveBeenCalled();
        expect(auth.requestAuth).not.toHaveBeenCalled();
      }
    );
  });

  describe("in a wave that stays on 6529.io", () => {
    it("keeps 6529.io's own delete and votes", async () => {
      const user = userEvent.setup();
      renderPage(entry(true));

      expect(screen.getByTestId("move")).toHaveTextContent("stays:known");
      expect(screen.getByTestId("vote-route")).toHaveTextContent("site");
      await user.click(screen.getByRole("button", { name: "Delete Drop" }));
      expect(
        await screen.findByRole("dialog", { name: "Delete Drop" })
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await waitFor(() =>
        expect(deleteDrop).toHaveBeenCalledWith({
          dropId: "0xe1",
          waveId: WAVE,
        })
      );
      expect(auth.requestAuth).toHaveBeenCalled();
      expect(writeChainWithdrawal).not.toHaveBeenCalled();
    });
  });
});
