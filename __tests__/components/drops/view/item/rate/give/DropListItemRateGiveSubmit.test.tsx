import { render, screen, fireEvent, act } from "@testing-library/react";
import React from "react";
import DropListItemRateGiveSubmit from "@/components/drops/view/item/rate/give/DropListItemRateGiveSubmit";
import { AuthContext } from "@/components/auth/Auth";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { DropVoteState } from "@/hooks/drops/types";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import { DropSize } from "@/helpers/waves/drop.helpers";

jest.useFakeTimers();

jest.mock("next/dynamic", () => {
  return function dynamic(importFunc: any) {
    const Component = (props: any) => {
      const mod = require("@/components/drops/view/item/rate/give/clap/DropListItemRateGiveClap");
      const Actual = mod.default || mod;
      return <Actual {...props} />;
    };
    return Component;
  };
});

jest.mock(
  "@/components/drops/view/item/rate/give/clap/DropListItemRateGiveClap",
  () => (props: any) => (
    <button
      data-testid="clap"
      onClick={props.saving ? undefined : props.onSubmit}
      aria-disabled={props.saving || undefined}
      disabled={!props.canVote}
    >
      clap
    </button>
  )
);

jest.mock("@/hooks/drops/useDropInteractionRules", () => ({
  useDropInteractionRules: jest.fn(),
}));

jest.mock("@tanstack/react-query", () => ({
  useMutation: jest.fn(),
  useQueryClient: jest.fn(),
}));

const mockChainVote = jest.fn();
let mockChainActive = false;
jest.mock("@/components/chain-waves/useChainWavesWriters", () => ({
  useChainWavesWriters: () =>
    mockChainActive ? { vote: mockChainVote } : null,
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: jest.fn(() => ({
    applyOptimisticDropUpdate: jest.fn(() => ({ rollback: jest.fn() })),
  })),
}));

const mutateAsync = jest.fn();
const useMutationMock = useMutation as jest.Mock;
const useQueryClientMock = useQueryClient as jest.Mock;
const invalidateQueries = jest.fn().mockResolvedValue(undefined);
const setQueriesData = jest.fn();
(useDropInteractionRules as jest.Mock).mockReturnValue({
  voteState: DropVoteState.CAN_VOTE,
});
const updateStream = jest.fn();
(useMyStreamActions as jest.Mock).mockReturnValue({
  applyOptimisticDropUpdate: updateStream,
});

const auth = {
  isAuthenticated: true,
  isDirectProfileSession: true,
  fetchingProfile: false,
  activeProfileProxy: null,
  requestAuth: jest.fn().mockResolvedValue({ success: true }),
  setToast: jest.fn(),
  connectedProfile: { handle: "me" },
} as any;
const wrapper = ({ children }: any) => (
  <AuthContext.Provider value={auth}>
    <ReactQueryWrapperContext.Provider value={{ onDropRateChange: jest.fn() }}>
      {children}
    </ReactQueryWrapperContext.Provider>
  </AuthContext.Provider>
);

const drop: any = {
  id: "1",
  wave: { id: "wave-1" },
  context_profile_context: { rating: 0 },
};

describe("DropListItemRateGiveSubmit", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    auth.requestAuth.mockResolvedValue({ success: true });
    useQueryClientMock.mockReturnValue({
      invalidateQueries,
      setQueriesData,
      getQueryData: jest.fn(),
    });
    useMutationMock.mockImplementation((config: any) => ({
      mutateAsync: async (variables: any) => {
        mutateAsync(variables);
        config.onSuccess?.(drop, variables);
        config.onSettled?.();
        return {};
      },
    }));
  });

  it("debounces submit and calls mutation", async () => {
    render(
      <DropListItemRateGiveSubmit
        rate={1}
        drop={drop}
        canVote
        onSuccessfulRateChange={() => {}}
      />,
      { wrapper }
    );
    fireEvent.click(screen.getByTestId("clap"));
    fireEvent.click(screen.getByTestId("clap"));

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    expect(updateStream).toHaveBeenCalledTimes(1);
    expect(auth.requestAuth).toHaveBeenCalled();
    expect(mutateAsync).toHaveBeenCalledWith({ rate: 2, category: "Rep" });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE, { wave_id: "wave-1" }],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_DECISIONS, { waveId: "wave-1" }],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.DROPS_LEADERBOARD, { waveId: "wave-1" }],
      refetchType: "none",
    });
    expect(invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: [QueryKey.DROPS, { waveId: "wave-1" }],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.DROP_VOTERS, { dropId: "1" }],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.DROP_VOTE_LOGS, { dropId: "1" }],
    });
  });

  it.each(["different profile", "recovered session"])(
    "discards queued clicks after a %s and accepts a fresh click",
    async (transition) => {
      const renderSession = (overrides = {}) => (
        <AuthContext.Provider value={{ ...auth, ...overrides }}>
          <DropListItemRateGiveSubmit
            rate={1}
            drop={drop}
            canVote
            onSuccessfulRateChange={() => {}}
          />
        </AuthContext.Provider>
      );
      const { rerender } = render(renderSession(), { wrapper });
      fireEvent.click(screen.getByTestId("clap"));
      act(() => jest.advanceTimersByTime(100));

      if (transition === "different profile") {
        rerender(renderSession({ connectedProfile: { handle: "other" } }));
      } else {
        rerender(renderSession({ fetchingProfile: true }));
        rerender(renderSession());
      }

      await act(async () => jest.advanceTimersByTime(400));
      expect(auth.requestAuth).not.toHaveBeenCalled();
      expect(mutateAsync).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTestId("clap"));
      await act(async () => jest.advanceTimersByTime(400));
      expect(mutateAsync).toHaveBeenCalledTimes(1);
      expect(mutateAsync).toHaveBeenCalledWith({ rate: 1, category: "Rep" });
    }
  );

  it("votes on the 6529 Network, without a 6529.io sign-in, and refetches only once the index has the block", async () => {
    mockChainActive = true;
    const included = Promise.withResolvers<void>();
    mockChainVote.mockReturnValueOnce(included.promise);
    useMutationMock.mockImplementation((config: any) => ({
      mutateAsync: async (variables: any) => {
        const updated = await config.mutationFn(variables);
        config.onSuccess?.(updated, variables);
        config.onSettled?.();
        return updated;
      },
    }));
    try {
      render(
        <DropListItemRateGiveSubmit
          rate={2}
          drop={drop}
          canVote
          onSuccessfulRateChange={() => {}}
        />,
        { wrapper }
      );
      const clap = screen.getByTestId("clap");
      clap.focus();
      fireEvent.click(clap);
      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      expect(mockChainVote).toHaveBeenCalledWith({ dropId: "1", amount: 2 });
      expect(auth.requestAuth).not.toHaveBeenCalled();
      expect(screen.getByRole("status")).toHaveTextContent(/saving/i);
      expect(clap).toHaveFocus();
      expect(clap).toBeEnabled();
      expect(clap).toHaveAttribute("aria-disabled", "true");
      expect(updateStream).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId("clap"));
      await act(async () => {
        included.resolve();
      });
      expect(mockChainVote).toHaveBeenCalledTimes(1);
      expect(updateStream).toHaveBeenCalledTimes(1);
      const draft = {
        ...drop,
        type: DropSize.FULL,
        rating: 5,
        realtime_rating: 5,
        raters_count: 1,
      };
      const { update } = updateStream.mock.calls[0]?.[0];
      update(draft);
      expect(draft).toMatchObject({
        rating: 7,
        realtime_rating: 7,
        raters_count: 2,
        context_profile_context: { rating: 2 },
      });
      update(draft);
      expect(draft.rating).toBe(7);
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(clap).toHaveFocus();
      expect(clap).toBeEnabled();
      expect(clap).not.toHaveAttribute("aria-disabled");
      expect(invalidateQueries).not.toHaveBeenCalledWith({
        queryKey: [QueryKey.DROP_VOTERS, { dropId: "1" }],
      });
      // The index reads final blocks once a minute: not before then.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(74_000);
      });
      expect(invalidateQueries).not.toHaveBeenCalledWith({
        queryKey: [QueryKey.DROP_VOTERS, { dropId: "1" }],
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: [QueryKey.DROP_VOTERS, { dropId: "1" }],
      });
    } finally {
      mockChainActive = false;
    }
  });

  it("leaves scores alone and restores the clap button on refusal", async () => {
    mockChainActive = true;
    const vote = Promise.withResolvers<void>();
    mockChainVote.mockReturnValueOnce(vote.promise);
    useMutationMock.mockImplementation((config) => ({
      mutateAsync: async (variables: unknown) => {
        try {
          await config.mutationFn(variables);
        } catch (error) {
          config.onError(error);
          throw error;
        } finally {
          config.onSettled();
        }
      },
    }));
    const onSuccess = jest.fn();
    try {
      render(
        <DropListItemRateGiveSubmit
          rate={2}
          drop={drop}
          canVote
          onSuccessfulRateChange={onSuccess}
        />,
        { wrapper }
      );
      const clap = screen.getByTestId("clap");
      clap.focus();
      fireEvent.click(clap);
      await act(async () => jest.advanceTimersByTime(400));
      expect(clap).toHaveFocus();
      expect(clap).toHaveAttribute("aria-disabled", "true");
      await act(async () => {
        vote.reject(new Error("Vote refused"));
      });
      expect(mockChainVote).toHaveBeenCalledTimes(1);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(updateStream).not.toHaveBeenCalled();
      expect(auth.setToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" })
      );
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(clap).toHaveFocus();
      expect(clap).toBeEnabled();
      expect(clap).not.toHaveAttribute("aria-disabled");
    } finally {
      mockChainActive = false;
    }
  });

  it("does not invalidate approval status when auth fails", async () => {
    auth.requestAuth.mockResolvedValueOnce({ success: false });
    render(
      <DropListItemRateGiveSubmit
        rate={1}
        drop={drop}
        canVote
        onSuccessfulRateChange={() => {}}
      />,
      { wrapper }
    );
    fireEvent.click(screen.getByTestId("clap"));

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    expect(auth.requestAuth).toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it("does not invalidate approval status when the rate update fails", async () => {
    useMutationMock.mockImplementation((config: any) => ({
      mutateAsync: async (variables: any) => {
        mutateAsync(variables);
        config.onError?.(new Error("API Error"));
        config.onSettled?.();
        return {};
      },
    }));

    render(
      <DropListItemRateGiveSubmit
        rate={1}
        drop={drop}
        canVote
        onSuccessfulRateChange={() => {}}
      />,
      { wrapper }
    );
    fireEvent.click(screen.getByTestId("clap"));

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    expect(mutateAsync).toHaveBeenCalled();
    expect(invalidateQueries).not.toHaveBeenCalled();
  });
});
