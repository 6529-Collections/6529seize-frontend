import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import MyStreamWaveMyVoteInput from "@/components/brain/my-stream/votes/MyStreamWaveMyVoteInput";
import { AuthContext } from "@/components/auth/Auth";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation, useQueryClient } from "@tanstack/react-query";

jest.mock("@tanstack/react-query", () => ({
  useMutation: jest.fn(),
  useQueryClient: jest.fn(),
}));
let mockChainWriters: { readonly vote: jest.Mock } | null = null;
jest.mock("@/components/chain-waves/useChainWavesWriters", () => ({
  useChainWavesWriters: () => mockChainWriters,
}));

const useMutationMock = useMutation as jest.Mock;
const useQueryClientMock = useQueryClient as jest.Mock;
const mutateAsync = jest.fn();
const invalidateQueries = jest.fn().mockResolvedValue(undefined);
const setQueriesData = jest.fn();

const auth = {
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
  id: "d1",
  wave: { id: "wave-1", voting_credit_type: ApiWaveCreditType.Tdh },
  context_profile_context: { rating: 0, min_rating: 0, max_rating: 10 },
};

const expectMaxVotes = (value: string, label = "Max for wave") => {
  const maxLabel = screen.getByText((_, element) => {
    return (
      element?.tagName.toLowerCase() === "p" &&
      element.textContent?.replace(/\s+/g, " ").trim() === `${label} ${value}`
    );
  });

  expect(maxLabel).toBeInTheDocument();
};

describe("MyStreamWaveMyVoteInput", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useQueryClientMock.mockReturnValue({
      invalidateQueries,
      setQueriesData,
      getQueryData: jest.fn(),
    });
    useMutationMock.mockImplementation((config: any) => ({
      mutateAsync: async (variables: {
        rate: number;
        previousRate: number;
      }) => {
        mutateAsync(variables);
        const response = {
          ...drop,
          id: "d1",
          context_profile_context: {
            rating: variables.rate,
            min_rating: 0,
            max_rating: 10,
          },
        };
        config.onSuccess?.(response, variables);
        return response;
      },
    }));
  });

  it("shows max votes from context with default wave scope", () => {
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 2, min_rating: 0, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithRating} />, { wrapper });
    expectMaxVotes("10");
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
  });

  it("shows max per drop for drop-scoped voting", () => {
    render(
      <MyStreamWaveMyVoteInput
        drop={{
          ...drop,
          wave: {
            ...drop.wave,
            voting_credit_scope: ApiWaveCreditScope.Drop,
          },
        }}
      />,
      { wrapper }
    );

    expectMaxVotes("10", "Max per drop");
    expect(screen.queryByText("Max for wave 10")).not.toBeInTheDocument();
  });

  it("uses the wave voting credit label in the input", () => {
    render(
      <MyStreamWaveMyVoteInput
        drop={{
          ...drop,
          wave: { id: "wave-1", voting_credit_type: ApiWaveCreditType.Rep },
        }}
      />,
      { wrapper }
    );

    expect(screen.getByText("Rep")).toBeInTheDocument();
    expect(screen.queryByText("TDH")).not.toBeInTheDocument();
  });

  it("keeps max visible with negative current rating", () => {
    const dropWithNegativeRating = {
      ...drop,
      context_profile_context: { rating: -2, min_rating: -10, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithNegativeRating} />, {
      wrapper,
    });
    expectMaxVotes("10");
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
  });

  it("keeps an unchanged legacy negative vote when negative votes are forbidden", () => {
    const dropWithLegacyNegativeRating = {
      ...drop,
      wave: { ...drop.wave, forbid_negative_votes: true },
      context_profile_context: { rating: -5, min_rating: -10, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithLegacyNegativeRating} />, {
      wrapper,
    });

    const input = screen.getByRole("textbox") as HTMLInputElement;

    expect(input.value).toBe("-5");
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Minimum is 0 TDH.");
    expect(input).toHaveAccessibleDescription(
      "Max for wave 10 Minimum is 0 TDH."
    );

    fireEvent.blur(input);
    fireEvent.submit(input.closest("form")!);

    expect(input.value).toBe("-5");
    expect(input).toHaveAccessibleDescription(
      "Max for wave 10 Minimum is 0 TDH."
    );
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("explains a refreshed maximum without changing the stored vote", () => {
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 8, min_rating: 0, max_rating: 10 },
    };
    const { rerender } = render(
      <MyStreamWaveMyVoteInput drop={dropWithRating} />,
      { wrapper }
    );
    const input = screen.getByRole("textbox");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(
      <MyStreamWaveMyVoteInput
        drop={{
          ...dropWithRating,
          context_profile_context: { rating: 8, min_rating: 0, max_rating: 5 },
        }}
      />
    );

    expect(input).toHaveValue("8");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Max for wave is 5 TDH."
    );
    expect(input).toHaveAccessibleDescription(
      "Max for wave 5 Max for wave is 5 TDH."
    );
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument();

    rerender(<MyStreamWaveMyVoteInput drop={dropWithRating} />);

    expect(input).toHaveValue("8");
    expect(input).toHaveAttribute("aria-invalid", "false");
    fireEvent.focus(input);
    expect(input).toHaveAccessibleDescription("Max for wave 10");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("keeps a dash draft for a legacy negative vote before submitting zero", async () => {
    const dropWithLegacyNegativeRating = {
      ...drop,
      wave: { ...drop.wave, forbid_negative_votes: true },
      context_profile_context: { rating: -5, min_rating: -10, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithLegacyNegativeRating} />, {
      wrapper,
    });

    const input = screen.getByRole("textbox") as HTMLInputElement;
    const submitButton = () =>
      screen.getByRole("button", { name: "Save vote" });

    fireEvent.change(input, { target: { value: "-" } });

    expect(input.value).toBe("-");
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument();

    fireEvent.submit(input.closest("form")!);

    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "0" } });

    expect(input.value).toBe("0");
    expect(submitButton()).not.toBeDisabled();

    fireEvent.click(submitButton());

    await waitFor(() => expect(auth.requestAuth).toHaveBeenCalled());
    expect(mutateAsync).toHaveBeenCalledWith({ rate: 0, previousRate: -5 });
  });

  it("submits zero when a legacy negative vote is manually changed to zero", async () => {
    const dropWithLegacyNegativeRating = {
      ...drop,
      wave: { ...drop.wave, forbid_negative_votes: true },
      context_profile_context: { rating: -5, min_rating: -10, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithLegacyNegativeRating} />, {
      wrapper,
    });

    const input = screen.getByRole("textbox") as HTMLInputElement;
    const submitButton = () =>
      screen.getByRole("button", { name: "Save vote" });

    fireEvent.change(input, { target: { value: "0" } });

    expect(input.value).toBe("0");
    expect(submitButton()).not.toBeDisabled();

    fireEvent.click(submitButton());

    await waitFor(() => expect(auth.requestAuth).toHaveBeenCalled());
    expect(mutateAsync).toHaveBeenCalledWith({ rate: 0, previousRate: -5 });
  });

  it("clamps typed negative values to zero when negative votes are forbidden", () => {
    const dropWithPositiveRating = {
      ...drop,
      wave: { ...drop.wave, forbid_negative_votes: true },
      context_profile_context: { rating: 4, min_rating: -10, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithPositiveRating} />, {
      wrapper,
    });

    const input = screen.getByRole("textbox") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "-3" } });

    expect(input.value).toBe("0");
  });

  it("keeps a positive API minimum when negative votes are forbidden", async () => {
    const dropWithPositiveMinimum = {
      ...drop,
      wave: { ...drop.wave, forbid_negative_votes: true },
      context_profile_context: { rating: 20, min_rating: 10, max_rating: 100 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithPositiveMinimum} />, {
      wrapper,
    });

    const input = screen.getByRole("textbox") as HTMLInputElement;
    const submitButton = () =>
      screen.getByRole("button", { name: "Save vote" });

    fireEvent.change(input, { target: { value: "5" } });

    expect(input.value).toBe("10");
    expect(submitButton()).not.toBeDisabled();

    fireEvent.click(submitButton());

    await waitFor(() => expect(auth.requestAuth).toHaveBeenCalled());
    expect(mutateAsync).toHaveBeenCalledWith({ rate: 10, previousRate: 20 });
  });

  it("preserves clamped vote feedback through blur until explicit submission", async () => {
    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });
    const input = screen.getByRole("textbox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "15" } });
    fireEvent.blur(input);

    expect(input).toHaveValue("10");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Max for wave is 10 TDH."
    );
    expect(input).toHaveAccessibleDescription(
      "Max for wave 10 Max for wave is 10 TDH."
    );
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));
    await waitFor(() => expect(auth.requestAuth).toHaveBeenCalled());
    expect(mutateAsync).toHaveBeenCalledWith({ rate: 10, previousRate: 0 });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears retained limit feedback after a valid edit", () => {
    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });
    const input = screen.getByRole("textbox");

    fireEvent.change(input, { target: { value: "15" } });
    fireEvent.blur(input);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Max for wave is 10 TDH."
    );

    fireEvent.change(input, { target: { value: "5" } });

    expect(input).toHaveValue("5");
    fireEvent.focus(input);
    expect(input).toHaveAccessibleDescription("Max for wave 10");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("requires explicit submission of the displayed limit after an oversized paste", async () => {
    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });
    const input = screen.getByRole("textbox");

    fireEvent.change(input, {
      target: { value: "1000000000000000000000" },
    });

    expect(input).toHaveValue("10");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Max for wave is 10 TDH."
    );

    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.submit(input.closest("form")!);

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ rate: 10, previousRate: 0 })
    );
    expect(auth.requestAuth).toHaveBeenCalledTimes(1);
  });

  it("clears stale limit feedback when live vote context changes", async () => {
    const { rerender } = render(<MyStreamWaveMyVoteInput drop={drop} />, {
      wrapper,
    });
    const input = screen.getByRole("textbox");

    fireEvent.change(input, { target: { value: "15" } });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Max for wave is 10 TDH."
    );

    rerender(
      <MyStreamWaveMyVoteInput
        drop={{
          ...drop,
          context_profile_context: { rating: 4, min_rating: 0, max_rating: 9 },
        }}
      />
    );

    expect(input).toHaveValue("4");
    fireEvent.focus(input);
    expect(input).toHaveAccessibleDescription("Max for wave 9");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ rate: 5, previousRate: 4 })
    );
    expect(auth.requestAuth).toHaveBeenCalledTimes(1);
  });

  it("retains Enter focus and blocks edits and repeat submission while authentication is pending", async () => {
    let finishAuth!: (result: { success: boolean }) => void;
    auth.requestAuth.mockReturnValueOnce(
      new Promise<{ success: boolean }>((resolve) => {
        finishAuth = resolve;
      })
    );
    const user = userEvent.setup();
    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.type(input, "5{Enter}");
    expect(auth.requestAuth).toHaveBeenCalledTimes(1);
    expect(input).toBeEnabled();
    expect(input).toHaveAttribute("readonly");
    expect(input).toHaveFocus();
    await user.type(input, "9{Enter}");
    expect(input).toHaveValue("5");
    expect(auth.requestAuth).toHaveBeenCalledTimes(1);
    expect(mutateAsync).not.toHaveBeenCalled();
    await act(async () => finishAuth({ success: true }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ rate: 5, previousRate: 0 })
    );
    expect(input).toHaveFocus();
    expect(input).not.toHaveAttribute("readonly");
  });

  it("does not submit when voting is closed", () => {
    render(<MyStreamWaveMyVoteInput drop={drop} isVotingClosed={true} />, {
      wrapper,
    });

    const input = screen.getByRole("textbox");
    expect(input).toBeDisabled();

    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.submit(input.closest("form")!);
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument();

    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("leaves saying a vote on the 6529 Network is in to the vote's own toast", async () => {
    const vote = jest.fn().mockResolvedValue("sent");
    mockChainWriters = { vote };
    try {
      render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });
      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: "5" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save vote" }));
      await waitFor(() =>
        expect(vote).toHaveBeenCalledWith({ dropId: drop.id, amount: 5 })
      );
      // The mutation's success runs after the vote resolves.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(auth.setToast).not.toHaveBeenCalled();
    } finally {
      mockChainWriters = null;
    }
  });

  it("says a vote on 6529.io is updated, with no note", async () => {
    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));
    await waitFor(() =>
      expect(auth.setToast).toHaveBeenCalledWith({
        message: "Vote updated.",
        type: "success",
      })
    );
  });

  it("updates input value immediately after successful vote", async () => {
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 2, min_rating: 0, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithRating} />, { wrapper });

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));

    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("5")
    );
    expectMaxVotes("10");
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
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
  });

  it("does not invalidate approval status when auth fails", async () => {
    auth.requestAuth.mockResolvedValueOnce({ success: false });

    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));

    await waitFor(() => expect(auth.requestAuth).toHaveBeenCalled());

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it("does not invalidate approval status when the vote update fails", async () => {
    useMutationMock.mockImplementation((config: any) => ({
      mutateAsync: async (variables: {
        rate: number;
        previousRate: number;
      }) => {
        mutateAsync(variables);
        const error = new Error("API Error");
        config.onError?.(error);
        throw error;
      },
    }));

    render(<MyStreamWaveMyVoteInput drop={drop} />, { wrapper });

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ rate: 5, previousRate: 0 })
    );

    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it("falls back to submitted value when response context is missing", async () => {
    useMutationMock.mockImplementation((config: any) => ({
      mutateAsync: async (variables: {
        rate: number;
        previousRate: number;
      }) => {
        mutateAsync(variables);
        const response = {
          ...drop,
          context_profile_context: undefined,
        };
        config.onSuccess?.(response, variables);
        return response;
      },
    }));

    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 2, min_rating: 0, max_rating: 10 },
    };
    render(<MyStreamWaveMyVoteInput drop={dropWithRating} />, { wrapper });

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));

    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("4")
    );
    expectMaxVotes("10");
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
  });

  it("resets draft value when live vote context changes", () => {
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 2, min_rating: 0, max_rating: 10 },
    };

    const { rerender } = render(
      <MyStreamWaveMyVoteInput drop={dropWithRating} />,
      {
        wrapper,
      }
    );

    const input = screen.getByRole("textbox");
    expect((input as HTMLInputElement).value).toBe("2");

    fireEvent.change(input, { target: { value: "7" } });
    expect((input as HTMLInputElement).value).toBe("7");

    const updatedDrop = {
      ...drop,
      context_profile_context: { rating: 4, min_rating: 0, max_rating: 9 },
    };
    rerender(<MyStreamWaveMyVoteInput drop={updatedDrop} />);

    const rerenderedInput = screen.getByRole("textbox");
    expect((rerenderedInput as HTMLInputElement).value).toBe("4");
    expectMaxVotes("9");
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
  });

  it("uses optimistic value, then follows updated parent context", async () => {
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 2, min_rating: 0, max_rating: 10 },
    };

    const { rerender } = render(
      <MyStreamWaveMyVoteInput drop={dropWithRating} />,
      {
        wrapper,
      }
    );

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));

    await waitFor(() => expectMaxVotes("10"));
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("5");

    const serverUpdatedDrop = {
      ...drop,
      context_profile_context: { rating: 6, min_rating: 0, max_rating: 9 },
    };
    rerender(<MyStreamWaveMyVoteInput drop={serverUpdatedDrop} />);

    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("6");
    expectMaxVotes("9");
    expect(screen.queryByText(/^Available/)).not.toBeInTheDocument();
  });

  it("explains an unchanged existing vote with zero change", () => {
    const onExplainVote = jest.fn();
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 4, min_rating: 0, max_rating: 10 },
    };

    render(
      <MyStreamWaveMyVoteInput
        drop={dropWithRating}
        onExplainVote={onExplainVote}
      />,
      { wrapper }
    );

    fireEvent.click(screen.getByRole("button", { name: "Explain vote" }));

    expect(onExplainVote).toHaveBeenCalledWith(4, 0);
  });

  it("explains a newly updated vote with its applied change", async () => {
    const onExplainVote = jest.fn();
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 2, min_rating: 0, max_rating: 10 },
    };

    render(
      <MyStreamWaveMyVoteInput
        drop={dropWithRating}
        onExplainVote={onExplainVote}
      />,
      { wrapper }
    );

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));

    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("5")
    );
    fireEvent.click(screen.getByRole("button", { name: "Explain vote" }));

    expect(onExplainVote).toHaveBeenCalledWith(5, 3);
  });

  it("explains only the latest change after sequential votes", async () => {
    const onExplainVote = jest.fn();
    const dropWithRating = {
      ...drop,
      context_profile_context: { rating: 5, min_rating: 0, max_rating: 10 },
    };

    render(
      <MyStreamWaveMyVoteInput
        drop={dropWithRating}
        onExplainVote={onExplainVote}
      />,
      { wrapper }
    );

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));
    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("8")
    );

    fireEvent.change(input, { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Save vote" }));
    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("10")
    );

    fireEvent.click(screen.getByRole("button", { name: "Explain vote" }));

    expect(onExplainVote).toHaveBeenCalledWith(10, 2);
  });
});
