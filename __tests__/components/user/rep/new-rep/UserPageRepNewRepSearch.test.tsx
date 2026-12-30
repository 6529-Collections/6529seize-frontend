import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useContext } from "react";
import { useChainRatingWriter } from "@/components/chain-identity/useChainRatingWriter";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import userEvent from "@testing-library/user-event";
import UserPageRepNewRepSearch from "@/components/user/rep/new-rep/UserPageRepNewRepSearch";
import { getGrantRepCategoriesToDisplay } from "@/components/user/rep/new-rep/grantRepCategoryOptions";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { useRepAllocation } from "@/hooks/useRepAllocation";

jest.unmock("react-use");

jest.mock(
  "@/components/user/rep/new-rep/UserPageRepNewRepSearchDropdown",
  () =>
    (props: {
      readonly state: string;
      readonly categories: readonly string[];
      readonly onRepSelect: (category: string) => void;
      readonly activeIndex?: number;
      readonly optionIdPrefix?: string;
    }) => (
      <div data-testid="dropdown">
        <span>{props.state}</span>
        {(props.state === "HAVE_RESULTS" ? props.categories : []).map(
          (category, index) => (
            <button
              key={category}
              type="button"
              role="option"
              id={`${props.optionIdPrefix ?? "mock-option-"}${index}`}
              aria-selected={props.activeIndex === index}
              tabIndex={-1}
              onClick={() => props.onRepSelect(category)}
            >
              {category}
            </button>
          )
        )}
      </div>
    )
);
jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: jest.fn(),
}));
jest.mock(
  "@/components/distribution-plan-tool/common/CircleLoader",
  () => () => <div data-testid="loader" />
);
jest.mock("@/hooks/useRepAllocation", () => ({
  useRepAllocation: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn().mockResolvedValue(true),
  commonApiPost: jest.fn(),
}));

describe("UserPageRepNewRepSearch", () => {
  const allocation = {
    repState: null,
    ratingStats: [],
    heroAvailableRep: 100,
    proxyAvailableCredit: null,
    minMaxValues: { min: -100, max: 100 },
    isError: false,
    isFetching: false,
    retry: jest.fn(),
  };
  const mockAllocation = jest.mocked(useRepAllocation);
  let suggestedCategories: string[];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useChainRatingWriter).mockReturnValue(null);
    mockAllocation.mockReturnValue(allocation);
    jest
      .mocked(commonApiFetch)
      .mockImplementation(async ({ endpoint }) =>
        endpoint.startsWith("rep/categories/availability?")
          ? true
          : suggestedCategories
      );
    suggestedCategories = ["MemesNominee"];
  });

  it("prefills known chips, changes categories, and distinguishes editing from a new grant", async () => {
    const user = userEvent.setup();
    suggestedCategories = ["Music"];
    const ratings = [
      {
        category: "AI",
        rating: 2000,
        contributor_count: 3,
        rater_contribution: 1000,
      },
      {
        category: "Research",
        rating: 500,
        contributor_count: 2,
        rater_contribution: -25,
      },
      {
        category: "Music",
        rating: 900,
        contributor_count: 1,
        rater_contribution: 0,
      },
    ];
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      ratingStats: ratings,
      repState: ratings.find((item) => item.category === category) ?? null,
    }));
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const own = screen.getByRole("group", { name: "You assigned" });
    expect(
      screen.queryByRole("group", { name: "On this profile" })
    ).not.toBeInTheDocument();
    await user.click(within(own).getByRole("button", { name: "AI 1,000" }));
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveValue("1000");
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    expect(amount).toHaveFocus();
    await waitFor(() => {
      const field = amount as HTMLInputElement;
      expect(field.selectionStart).toBe(field.selectionEnd);
    });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(
      screen.queryByText(
        "Enter the total you want to give, including any existing rating."
      )
    ).toBeVisible();
    expect(
      within(own).getByRole("button", { name: "AI 1,000" })
    ).toHaveAttribute("aria-pressed", "true");
    await user.clear(amount);
    await user.type(amount, "1200");
    await user.click(screen.getByRole("button", { name: "Research -25" }));
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveValue("-25");
    expect(screen.getByText("Current Rep:").parentElement).toHaveTextContent(
      "Current Rep:-25"
    );
    expect(screen.getByText("Adjustment:").parentElement).toHaveTextContent(
      "Adjustment:0"
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Change category" }));
    await user.type(
      screen.getByRole("combobox", { name: "Category to grant REP for" }),
      "mus"
    );
    expect(
      screen.queryByRole("button", { name: "AI 1,000" })
    ).not.toBeInTheDocument();
    await user.click(await screen.findByRole("option", { name: "Music" }));
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveValue("0");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
    expect(screen.getByText("Current Rep:").parentElement).toHaveTextContent(
      "Current Rep:0"
    );
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "rep/categories/availability?param=mus",
      })
    );
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "rep/categories/availability?param=Music",
      })
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.click(search);
    await user.keyboard("{End}{Backspace}@");
    expect(search).toHaveValue("Musi@");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "These characters can't be used"
    );
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it.each([
    { ratingStats: [] },
    {
      ratingStats: [
        {
          category: "Music",
          rating: 900,
          contributor_count: 1,
          rater_contribution: 0,
        },
      ],
    },
  ])(
    "omits chip groups when no REP has been assigned (%j)",
    ({ ratingStats }) => {
      mockAllocation.mockReturnValue({ ...allocation, ratingStats });
      render(
        <UserPageRepNewRepSearch
          overview={null}
          profile={{ query: "recipient" } as ApiIdentity}
        />
      );
      expect(
        screen.getByRole("combobox", { name: "Category to grant REP for" })
      ).toHaveValue("");
      expect(screen.queryByRole("group")).not.toBeInTheDocument();
      expect(screen.getByText("Your available REP:")).toBeVisible();
      expect(screen.getByText("Your REP assigned to recipient:")).toBeVisible();
      expect(
        screen.getByText("Your REP assigned to recipient:").parentElement
      ).toHaveTextContent("Your REP assigned to recipient:0");
      expect(
        screen.queryByText("No REP assigned yet.")
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("textbox", {
          name: "Your total REP for this category",
        })
      ).toBeEnabled();
      expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
    }
  );

  it("retains an over-budget draft on blur and enables Save only after a valid change", async () => {
    const user = userEvent.setup();
    const rating = {
      category: "Art",
      rating: 20,
      contributor_count: 1,
      rater_contribution: 20,
    };
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      ratingStats: [rating],
      repState: category === "Art" ? rating : null,
    }));
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    await user.click(screen.getByRole("button", { name: "Art 20" }));
    const input = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.clear(input);
    await user.type(input, "101");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText("Your available REP:", { exact: true }).parentElement
    ).toHaveClass("tw-text-rose-400");
    await user.tab();
    expect(input).toHaveValue("101");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.clear(input);
    await user.type(input, "30");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("Current Rep:+20");
    expect(screen.getByRole("status")).toHaveTextContent("Adjustment:+10");
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("ignores a delayed search choice after the user picks a known category", async () => {
    const user = userEvent.setup();
    const rating = {
      category: "Art",
      rating: 20,
      contributor_count: 1,
      rater_contribution: 20,
    };
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      ratingStats: [rating],
      repState: category === "Art" ? rating : null,
    }));
    let finish = (_value: boolean) => {};
    jest.mocked(commonApiFetch).mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      })
    );
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(search, "Other{enter}");
    await user.clear(search);
    await user.click(screen.getByRole("button", { name: "Art 20" }));
    await act(async () => {
      finish(true);
    });
    expect(search).toHaveValue("Art");
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveValue("20");
  });

  it("ignores a category check from the previous account", async () => {
    const user = userEvent.setup();
    suggestedCategories = ["Art"];
    let finish = (_value: boolean) => {};
    jest.mocked(commonApiFetch).mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      })
    );
    function Harness({ identity }: { readonly identity: string }) {
      const auth = useContext(AuthContext);
      return (
        <AuthContext.Provider
          value={{ ...auth, connectedProfile: { id: identity } as ApiIdentity }}
        >
          <UserPageRepNewRepSearch
            overview={null}
            profile={{ query: "recipient" } as ApiIdentity}
          />
        </AuthContext.Provider>
      );
    }
    const { rerender } = render(<Harness identity="first" />);
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(search, "Art{Enter}");
    await waitFor(() =>
      expect(commonApiFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "rep/categories/availability?param=Art",
        })
      )
    );
    rerender(<Harness identity="second" />);
    const nextSearch = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    const nextAmount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(nextAmount, "45");
    await act(async () => {
      finish(true);
    });
    expect(nextSearch).toHaveValue("");
    expect(nextAmount).toHaveValue("45");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it.each(["category", "cancel"])(
    "respects focus on %s when the rating arrives",
    async (focus) => {
      const user = userEvent.setup();
      suggestedCategories = ["Art"];
      const onCancel = jest.fn();
      const props = {
        overview: null,
        profile: { query: "recipient" } as ApiIdentity,
        onCancel,
      };
      const { rerender } = render(<UserPageRepNewRepSearch {...props} />);
      await user.type(
        screen.getByRole("combobox", { name: "Category to grant REP for" }),
        "Art{Enter}"
      );
      await screen.findByRole("button", { name: "Change category" });
      const amount = screen.getByRole("textbox", {
        name: "Your total REP for this category",
      });
      const cancel = screen.getByRole("button", { name: "Cancel" });
      expect(screen.queryByText("Current Rep:")).not.toBeInTheDocument();
      if (focus === "cancel") {
        await user.type(amount, "15");
        await user.tab();
        expect(cancel).toHaveFocus();
      }
      mockAllocation.mockReturnValue({
        ...allocation,
        repState: {
          category: "Art",
          rating: 20,
          contributor_count: 1,
          rater_contribution: 20,
        },
      });
      rerender(<UserPageRepNewRepSearch {...props} />);
      expect(screen.getByText("Current Rep:")).toBeVisible();
      if (focus === "cancel") {
        expect(cancel).toHaveFocus();
        expect(amount).toHaveValue("15");
        await user.keyboard("{Enter}");
        expect(onCancel).toHaveBeenCalledTimes(1);
      } else {
        expect(amount).toHaveFocus();
        expect(amount).toHaveValue("20");
      }
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it("keeps the normal focus ring until category bounds are ready", async () => {
    const user = userEvent.setup();
    suggestedCategories = ["Art"];
    mockAllocation.mockReturnValue({
      ...allocation,
      heroAvailableRep: 0,
      minMaxValues: { min: 0, max: 0 },
    });
    const props = {
      overview: null,
      profile: { query: "recipient" } as ApiIdentity,
    };
    const { rerender } = render(<UserPageRepNewRepSearch {...props} />);
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(amount, "15");
    expect(amount).toHaveClass("focus:tw-ring-primary-400");
    expect(amount).toHaveAttribute("aria-invalid", "false");
    await user.type(
      screen.getByRole("combobox", { name: "Category to grant REP for" }),
      "Art{Enter}"
    );
    await screen.findByRole("button", { name: "Change category" });
    expect(amount).toHaveClass("focus:tw-ring-primary-400");
    expect(amount).toHaveAttribute("aria-invalid", "false");
    mockAllocation.mockReturnValue({
      ...allocation,
      heroAvailableRep: 0,
      minMaxValues: { min: -20, max: 20 },
      repState: {
        category: "Art",
        rating: 20,
        contributor_count: 1,
        rater_contribution: 20,
      },
    });
    rerender(<UserPageRepNewRepSearch {...props} />);
    expect(amount).toHaveValue("15");
    expect(amount).toHaveClass("focus:tw-ring-primary-400");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("keeps the grant locked and open until the shared rating refresh completes", async () => {
    const user = userEvent.setup();
    let finishRefresh = () => {};
    const refresh = new Promise<void>((resolve) => {
      finishRefresh = resolve;
    });
    const onProfileRepModify = jest.fn(() => refresh);
    const onSuccess = jest.fn();
    jest.mocked(commonApiPost).mockResolvedValue(undefined);
    mockAllocation.mockReturnValue({
      ...allocation,
      repState: {
        category: "Art",
        rating: 0,
        contributor_count: 0,
        rater_contribution: 0,
      },
    });
    suggestedCategories = ["Art"];
    function Harness() {
      const auth = useContext(AuthContext);
      const queries = useContext(ReactQueryWrapperContext);
      return (
        <AuthContext.Provider
          value={{ ...auth, requestAuth: async () => ({ success: true }) }}
        >
          <ReactQueryWrapperContext.Provider
            value={{ ...queries, onProfileRepModify }}
          >
            <UserPageRepNewRepSearch
              overview={null}
              profile={{ query: "recipient" } as ApiIdentity}
              onSuccess={onSuccess}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );
    }
    render(<Harness />);
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(amount, "25{Enter}");
    expect(commonApiPost).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
    await user.type(
      screen.getByRole("combobox", { name: "Category to grant REP for" }),
      "Art{Enter}"
    );
    await screen.findByRole("button", { name: "Change category" });
    expect(amount).toHaveValue("25");
    const grant = screen.getByRole("button", {
      name: "Grant Rep",
    });
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onProfileRepModify).toHaveBeenCalledTimes(1));
    expect(grant).toBeDisabled();
    expect(amount).toHaveValue("25");
    expect(onSuccess).not.toHaveBeenCalled();
    await act(async () => {
      finishRefresh();
    });
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(commonApiPost).toHaveBeenCalledTimes(1);
    expect(commonApiPost).toHaveBeenCalledWith({
      endpoint: "profiles/recipient/rep/rating",
      errorMode: "structured",
      body: { amount: 25, category: "Art" },
    });
  });

  it("keeps a valid draft when a Network rating needs a wallet", async () => {
    const user = userEvent.setup();
    const onSuccess = jest.fn();
    const write = jest
      .fn()
      .mockRejectedValue(
        new ChainOperationError("signer_mismatch", "internal", "NO_WALLET")
      );
    jest.mocked(useChainRatingWriter).mockReturnValue(write);
    const setToast = jest.fn();
    function WithToasts({ children }: { readonly children: React.ReactNode }) {
      const auth = useContext(AuthContext);
      return (
        <AuthContext value={{ ...auth, setToast }}>{children}</AuthContext>
      );
    }
    const rating = {
      category: "Art",
      rating: 20,
      contributor_count: 1,
      rater_contribution: 20,
    };
    mockAllocation.mockReturnValue({
      ...allocation,
      ratingStats: [rating],
      repState: rating,
    });
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
        onSuccess={onSuccess}
      />,
      { wrapper: WithToasts }
    );
    await user.click(screen.getByRole("button", { name: "Art 20" }));
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.clear(amount);
    await user.type(amount, "69");
    await user.click(screen.getByRole("button", { name: "Save" }));

    const alert = await screen.findByRole("alert");
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Check your connected wallet" })
    );
    expect(within(alert).getByRole("heading")).toHaveTextContent(
      "Check your connected wallet"
    );
    expect(alert).toHaveTextContent(
      "Connect a wallet linked to your profile, then try again. Your REP draft is still here."
    );
    expect(alert).not.toHaveTextContent(/category name|AI filter|internal/i);
    expect(
      screen.getByRole("combobox", { name: "Category to grant REP for" })
    ).toHaveAttribute("aria-invalid", "false");
    await user.click(
      within(alert).getByRole("button", { name: "Dismiss error" })
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(amount).toHaveValue("69");
    expect(write).toHaveBeenCalledTimes(1);
    expect(commonApiPost).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("retains an edit after a failed save and lets the user retry", async () => {
    const user = userEvent.setup();
    const onSuccess = jest.fn();
    const rating = {
      category: "Art",
      rating: 20,
      contributor_count: 1,
      rater_contribution: 20,
    };
    mockAllocation.mockReturnValue({
      ...allocation,
      ratingStats: [rating],
      repState: rating,
    });
    jest
      .mocked(commonApiPost)
      .mockRejectedValueOnce({
        status: 500,
        response: { body: { message: "Server internals" } },
      })
      .mockResolvedValueOnce(undefined);
    function Harness() {
      const auth = useContext(AuthContext);
      const queries = useContext(ReactQueryWrapperContext);
      return (
        <AuthContext
          value={{ ...auth, requestAuth: async () => ({ success: true }) }}
        >
          <ReactQueryWrapperContext
            value={{ ...queries, onProfileRepModify: async () => {} }}
          >
            <UserPageRepNewRepSearch
              overview={null}
              profile={{ query: "recipient" } as ApiIdentity}
              onSuccess={onSuccess}
            />
          </ReactQueryWrapperContext>
        </AuthContext>
      );
    }
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Art 20" }));
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.clear(amount);
    await user.type(amount, "35");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't update this REP rating.");
    expect(alert).toHaveTextContent(
      "We couldn’t confirm the save. Check your REP rating before trying again."
    );
    expect(alert).not.toHaveTextContent(/category name|AI filter|internals/i);
    expect(
      screen.getByRole("combobox", { name: "Category to grant REP for" })
    ).toHaveAttribute("aria-invalid", "false");
    expect(amount).toHaveValue("35");
    expect(onSuccess).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(commonApiPost).toHaveBeenCalledTimes(2);
  });

  it("does not close the replacement form when an old account save finishes", async () => {
    const user = userEvent.setup();
    let finishRefresh = () => {};
    const refresh = new Promise<void>((resolve) => {
      finishRefresh = resolve;
    });
    const onProfileRepModify = jest.fn(() => refresh);
    const onSuccess = jest.fn();
    const rating = {
      category: "Art",
      rating: 20,
      contributor_count: 1,
      rater_contribution: 20,
    };
    mockAllocation.mockReturnValue({
      ...allocation,
      ratingStats: [rating],
      repState: rating,
    });
    jest.mocked(commonApiPost).mockResolvedValue(undefined);
    function Harness({ identity }: { readonly identity: string }) {
      const auth = useContext(AuthContext);
      const queries = useContext(ReactQueryWrapperContext);
      return (
        <AuthContext.Provider
          value={{
            ...auth,
            connectedProfile: { id: identity } as ApiIdentity,
            requestAuth: async () => ({ success: true }),
          }}
        >
          <ReactQueryWrapperContext.Provider
            value={{ ...queries, onProfileRepModify }}
          >
            <UserPageRepNewRepSearch
              overview={null}
              profile={{ query: "recipient" } as ApiIdentity}
              onSuccess={onSuccess}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );
    }
    const { rerender } = render(<Harness identity="first" />);
    await user.click(screen.getByRole("button", { name: "Art 20" }));
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.clear(amount);
    await user.type(amount, "35");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onProfileRepModify).toHaveBeenCalledTimes(1));
    rerender(<Harness identity="second" />);
    const nextAmount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(nextAmount, "45");
    await act(async () => {
      finishRefresh();
    });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(nextAmount).toHaveValue("45");
    expect(
      screen.getByRole("combobox", { name: "Category to grant REP for" })
    ).not.toHaveAttribute("readonly");
    expect(commonApiPost).toHaveBeenCalledTimes(1);
    expect(onProfileRepModify).toHaveBeenCalledWith(
      expect.objectContaining({
        connectedProfile: expect.objectContaining({ id: "first" }),
      })
    );
  });

  it("preserves a typed amount when a delayed rating response arrives", async () => {
    const user = userEvent.setup();
    mockAllocation.mockReturnValue({
      ...allocation,
      minMaxValues: { min: 0, max: 0 },
    });
    suggestedCategories = ["Art"];
    const props = {
      overview: null,
      profile: { query: "recipient" } as ApiIdentity,
    };
    const { rerender } = render(<UserPageRepNewRepSearch {...props} />);
    await user.type(
      screen.getByRole("combobox", { name: "Category to grant REP for" }),
      "Art"
    );
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await waitFor(() => expect(amount).toHaveValue("0"));
    await user.clear(amount);
    await user.type(amount, "25");
    await user.tab();
    expect(amount).toHaveValue("25");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();

    mockAllocation.mockReturnValue({
      ...allocation,
      repState: {
        category: "Art",
        rating: 0,
        contributor_count: 0,
        rater_contribution: 0,
      },
    });
    rerender(<UserPageRepNewRepSearch {...props} />);

    expect(amount).toHaveValue("25");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeEnabled();
  });

  it("prefills the saved rating and keeps edits through background refreshes", async () => {
    const user = userEvent.setup();
    const props = {
      overview: null,
      profile: { query: "recipient" } as ApiIdentity,
    };
    const { rerender } = render(<UserPageRepNewRepSearch {...props} />);
    suggestedCategories = ["Art"];
    await user.type(
      screen.getByRole("combobox", { name: "Category to grant REP for" }),
      "Art"
    );
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    const repState = {
      category: "Art",
      rating: 20,
      contributor_count: 1,
      rater_contribution: 20,
    };
    await waitFor(() => expect(amount).toHaveValue("0"));
    mockAllocation.mockReturnValue({ ...allocation, repState });
    rerender(<UserPageRepNewRepSearch {...props} />);
    expect(amount).toHaveValue("20");

    await user.clear(amount);
    await user.type(amount, "35");
    mockAllocation.mockReturnValue({
      ...allocation,
      repState: { ...repState },
    });
    rerender(<UserPageRepNewRepSearch {...props} />);

    expect(amount).toHaveValue("35");
  });

  it("clears the previous category draft and prefills the next category", async () => {
    const user = userEvent.setup();
    suggestedCategories = ["Art", "Research"];
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      repState: category
        ? {
            category,
            rating: 20,
            contributor_count: 1,
            rater_contribution: category === "Art" ? 20 : 7,
          }
        : null,
    }));
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(search, "Art");
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await waitFor(() => expect(amount).toHaveValue("20"));
    await user.clear(amount);
    await user.type(amount, "30");
    await user.clear(search);
    await user.type(search, "Research");
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", {
          name: "Your total REP for this category",
        })
      ).toHaveValue("7")
    );
  });

  it("allows entering an amount before choosing a category while keeping Grant Rep disabled", () => {
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
        onCancel={jest.fn()}
      />
    );
    expect(
      screen.getByRole("textbox", {
        name: "Your total REP for this category",
      })
    ).toBeEnabled();
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveAttribute("placeholder", "0");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(screen.queryByText("Current Rep:")).not.toBeInTheDocument();
  });

  it.each(["25", "0", "-25"])(
    "keeps a pre-category amount of %s when selecting an assigned chip",
    async (draft) => {
      const user = userEvent.setup();
      const rating = {
        category: "Art",
        rating: 20,
        contributor_count: 1,
        rater_contribution: 20,
      };
      mockAllocation.mockImplementation(({ category }) => ({
        ...allocation,
        ratingStats: [rating],
        repState: category === "Art" ? rating : null,
      }));
      render(
        <UserPageRepNewRepSearch
          overview={null}
          profile={{ query: "recipient" } as ApiIdentity}
        />
      );
      const amount = screen.getByRole("textbox", {
        name: "Your total REP for this category",
      });
      await user.type(amount, `${draft}{Enter}`);
      expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
      expect(commonApiPost).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Art 20" }));
      expect(amount).toHaveValue(draft);
      expect(amount).toHaveFocus();
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
      expect(screen.getByText("Current Rep:").parentElement).toHaveTextContent(
        "Current Rep:+20"
      );
    }
  );

  it("shows the minimum-length prompt on empty focus and loading after three characters", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );

    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.click(search);
    expect(screen.getByText("MIN_LENGTH_ERROR")).toBeInTheDocument();
    await user.type(search, "ar");
    expect(screen.getByText("MIN_LENGTH_ERROR")).toBeInTheDocument();
    await user.type(search, "t");

    expect(screen.getByText("LOADING")).toBeInTheDocument();
  });

  it("associates category validation with the search and clears it on edit", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    expect(search).toHaveAttribute("aria-invalid", "false");
    await user.type(search, "ar{Enter}");
    const error = await screen.findByRole("alert");
    expect(search).toHaveAttribute("aria-invalid", "true");
    expect(search).toHaveAccessibleDescription(/Use at least 3 characters\./);
    expect(search.getAttribute("aria-describedby")?.split(" ")).toContain(
      error.parentElement?.id
    );
    expect(commonApiFetch).not.toHaveBeenCalled();
    await user.type(search, "t");
    expect(search).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("checks typed categories after a pause and ignores approval for older text", async () => {
    const user = userEvent.setup();
    let approveOldCategory = () => {};
    const oldApproval = new Promise<boolean>((resolve) => {
      approveOldCategory = () => resolve(true);
    });
    jest.mocked(commonApiFetch).mockImplementation(async ({ endpoint }) => {
      if (endpoint === "rep/categories/availability?param=Artist")
        return oldApproval;
      if (endpoint === "rep/categories/availability?param=artist")
        throw new Error("Category rejected");
      return suggestedCategories;
    });
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(search, "Artist");
    expect(commonApiFetch).not.toHaveBeenCalled();
    expect(amount).toHaveValue("");
    await waitFor(() =>
      expect(commonApiFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "rep/categories/availability?param=Artist",
        })
      )
    );
    await user.clear(search);
    await user.type(search, "artist");
    await act(async () => {
      approveOldCategory();
    });
    expect(amount).toHaveValue("");
    expect(
      screen.queryByRole("button", { name: "Change category" })
    ).not.toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Category rejected"
    );
    expect(search).toHaveAccessibleDescription(/Category rejected/);
    expect(amount).toHaveValue("");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
  });

  it("explains an unavailable category when the endpoint returns false", async () => {
    const user = userEvent.setup();
    jest
      .mocked(commonApiFetch)
      .mockImplementation(async ({ endpoint }) =>
        endpoint.startsWith("rep/categories/availability?")
          ? false
          : suggestedCategories
      );
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(search, " Artist ");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This category name is unavailable. Try a different name."
    );
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "rep/categories/availability?param=Artist",
      })
    );
    expect(search).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
  });

  it("reuses approval when Enter confirms the typed category without suggestions and preserves the amount", async () => {
    const user = userEvent.setup();
    suggestedCategories = [];
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      repState: category
        ? { category, rating: 0, contributor_count: 0, rater_contribution: 0 }
        : null,
    }));
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(search, "Art");
    await waitFor(() => expect(amount).toHaveValue("0"));
    await user.clear(amount);
    await user.type(amount, "25");
    await user.click(search);
    await user.keyboard("{Enter}");

    expect(
      await screen.findByRole("button", { name: "Change category" })
    ).toBeInTheDocument();
    expect(amount).toHaveValue("25");
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeEnabled();
    expect(
      jest
        .mocked(commonApiFetch)
        .mock.calls.filter(
          ([{ endpoint }]) =>
            endpoint === "rep/categories/availability?param=Art"
        )
    ).toHaveLength(1);
  });

  it("counts Unicode characters consistently for the search minimum", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );

    await user.type(
      screen.getByPlaceholderText("Category to grant REP for"),
      "😀😀"
    );

    expect(screen.getByText("MIN_LENGTH_ERROR")).toBeInTheDocument();
  });

  it("keeps submission guidance and uses Change category to search again", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const input = screen.getByPlaceholderText("Category to grant REP for");

    await user.type(input, "meme");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "MemesNominee" })).toBeVisible()
    );
    await user.click(screen.getByRole("option", { name: "MemesNominee" }));
    await waitFor(() => expect(input).toHaveValue("MemesNominee"));
    expect(
      within(screen.getByText(/Memes submissions require/)).getByText(
        "MemesNominee"
      )
    ).toHaveClass("tw-text-emerald-400");

    await user.click(screen.getByRole("button", { name: "Change category" }));
    expect(input).toHaveFocus();
    await user.keyboard("meme");

    await waitFor(() =>
      expect(screen.getByRole("option", { name: "MemesNominee" })).toBeVisible()
    );
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "rep/categories/availability?param=MemesNominee",
      })
    );
  });

  it("warns when a typed MemesNominee look-alike is ready", async () => {
    const user = userEvent.setup();
    suggestedCategories = ["MemesNominee", "Memes nominee"];
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const input = screen.getByPlaceholderText("Category to grant REP for");

    await user.type(input, "Memes nominee");
    await screen.findByText(
      '"Memes nominee" is a separate category. Only MemesNominee counts for submissions.'
    );
    expect(input).toHaveValue("Memes nominee");
    expect(input).toHaveClass("tw-ring-iron-700/60");
    expect(input).not.toHaveClass("tw-border-amber-400/50");
    expect(
      screen.getByText(
        '"Memes nominee" is a separate category. Only MemesNominee counts for submissions.'
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Memes submissions require/)
    ).not.toBeInTheDocument();
  });

  it("selects the first loaded canonical suggestion when Enter is pressed on a look-alike", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const input = screen.getByPlaceholderText("Category to grant REP for");

    await user.type(input, "memes nominee");
    const first = await screen.findByRole("option", { name: "MemesNominee" });
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", first.id);
    await user.keyboard("{Enter}");

    await waitFor(() => expect(input).toHaveValue("MemesNominee"));
    await waitFor(() =>
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    );
    expect(
      screen.getByRole("button", { name: "Change category" })
    ).toBeInTheDocument();
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("keeps every returned suggestion and moves the active selection without changing the query", async () => {
    const user = userEvent.setup();
    const returned = Array.from(
      { length: 16 },
      (_, index) => `Community category ${index}`
    );
    suggestedCategories = [...returned, "MemesNominee"];
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const input = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(input, "memes no");

    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(17));
    const list = screen.getByRole("listbox");
    expect(input).toHaveAttribute("aria-controls", list.id);
    expect(input).toHaveAttribute("aria-expanded", "true");
    for (const category of returned) {
      expect(
        within(list).getByRole("option", { name: category })
      ).toBeVisible();
    }
    const canonical = within(list).getByRole("option", {
      name: "MemesNominee",
    });
    expect(canonical).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}");
    const next = within(list).getByRole("option", {
      name: "Community category 0",
    });
    expect(next).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", next.id);
    expect(input).toHaveValue("memes no");
    await user.keyboard("{ArrowUp}");
    expect(canonical).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(input).toHaveValue("Community category 0"));
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "rep/categories/availability?param=Community+category+0",
      })
    );
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("shows one unchanged look-alike warning immediately while typing", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const input = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(input, "Memes nominee");
    const warning =
      '"Memes nominee" is a separate category. Only MemesNominee counts for submissions.';
    expect(screen.getAllByText(warning)).toHaveLength(1);
    expect(
      screen.queryByText(/Memes submissions require/)
    ).not.toBeInTheDocument();
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("does not select a suggestion while Enter commits IME text", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const input = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    await user.type(input, "memes no");
    await screen.findByRole("option", { name: "MemesNominee" });
    const canonicalChecks = () =>
      jest
        .mocked(commonApiFetch)
        .mock.calls.filter(
          ([{ endpoint }]) =>
            endpoint === "rep/categories/availability?param=MemesNominee"
        ).length;
    const checksBefore = canonicalChecks();
    await act(async () => {
      fireEvent.keyDown(input, {
        key: "Enter",
        code: "Enter",
        isComposing: true,
      });
    });

    expect(input).toHaveValue("memes no");
    expect(screen.getByRole("listbox")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Change category" })
    ).not.toBeInTheDocument();
    expect(canonicalChecks()).toBe(checksBefore);
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("surfaces only the exact submission category ahead of its presentation variant", () => {
    expect(
      getGrantRepCategoriesToDisplay({
        search: "Memes-Nominee",
        categories: [],
        showSubmissionSuggestion: true,
      })
    ).toEqual(["MemesNominee"]);

    expect(
      getGrantRepCategoriesToDisplay({
        search: "memes nomin",
        categories: ["Memes Nominee", "Memes nominee"],
        showSubmissionSuggestion: true,
      })
    ).toEqual(["MemesNominee", "Memes Nominee", "Memes nominee"]);

    expect(
      getGrantRepCategoriesToDisplay({
        search: "Top Artist",
        categories: ["top artist"],
        showSubmissionSuggestion: true,
      })
    ).toEqual(["top artist"]);
  });

  it("offers, checks and grants Help6529 Credits like any other category", async () => {
    expect(
      getGrantRepCategoriesToDisplay({
        search: "Help",
        categories: ["Help6529 Credits"],
        showSubmissionSuggestion: true,
      })
    ).toEqual(["Help6529 Credits"]);

    const user = userEvent.setup();
    const onSuccess = jest.fn();
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      repState: category
        ? { category, rating: 0, contributor_count: 0, rater_contribution: 0 }
        : null,
    }));
    jest.mocked(commonApiPost).mockResolvedValueOnce(undefined);
    function Harness() {
      const auth = useContext(AuthContext);
      const queries = useContext(ReactQueryWrapperContext);
      return (
        <AuthContext
          value={{ ...auth, requestAuth: async () => ({ success: true }) }}
        >
          <ReactQueryWrapperContext
            value={{ ...queries, onProfileRepModify: async () => {} }}
          >
            <UserPageRepNewRepSearch
              overview={null}
              profile={{ query: "recipient" } as ApiIdentity}
              onSuccess={onSuccess}
            />
          </ReactQueryWrapperContext>
        </AuthContext>
      );
    }
    render(<Harness />);
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(search, "Help6529 Credits");
    await waitFor(() => expect(amount).toHaveValue("0"));
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "rep/categories/availability?param=Help6529+Credits",
      })
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, "25");
    await user.click(screen.getByRole("button", { name: "Grant Rep" }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(commonApiPost).toHaveBeenCalledWith({
      endpoint: "profiles/recipient/rep/rating",
      errorMode: "structured",
      body: { amount: 25, category: "Help6529 Credits" },
    });
  });

  it.each([
    ["!Great work", "Start with a letter or a number."],
    [
      "Diseño",
      'These letters or numbers can\'t be used: "ñ". Use plain letters A to Z and numbers 0 to 9, for example n for ñ.',
    ],
    [
      "Sci-Fi",
      "These characters can't be used in a new category name: \"-\". Stick to letters A to Z, numbers, spaces and , . ? ! ' ( )",
    ],
  ])(
    "names what's wrong with a typed %j before any check or save",
    async (typed, message) => {
      const user = userEvent.setup();
      render(
        <UserPageRepNewRepSearch
          overview={null}
          profile={{ query: "recipient" } as ApiIdentity}
        />
      );
      const search = screen.getByRole("combobox", {
        name: "Category to grant REP for",
      });
      await user.type(search, typed);
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(search).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
      expect(commonApiFetch).not.toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: expect.stringContaining("rep/categories/availability"),
        })
      );
      expect(
        screen.queryByRole("button", { name: "Change category" })
      ).not.toBeInTheDocument();
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it("names what's wrong with a suggestion the network would refuse", async () => {
    const user = userEvent.setup();
    suggestedCategories = ["!Great work"];
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    await user.type(
      screen.getByRole("combobox", { name: "Category to grant REP for" }),
      "Great"
    );
    await user.click(
      await screen.findByRole("option", { name: "!Great work" })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Start with a letter or a number."
    );
    expect(commonApiFetch).not.toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: expect.stringContaining("param=%21Great"),
      })
    );
    expect(
      screen.queryByRole("button", { name: "Change category" })
    ).not.toBeInTheDocument();
  });

  it("takes a typed name with commas, marks and doubled spaces", async () => {
    const user = userEvent.setup();
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    const search = screen.getByRole("combobox", {
      name: "Category to grant REP for",
    });
    const amount = screen.getByRole("textbox", {
      name: "Your total REP for this category",
    });
    await user.type(search, "Wait,  what?!");
    await waitFor(() => expect(amount).toHaveValue("0"));
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: `rep/categories/availability?${new URLSearchParams({
          param: "Wait,  what?!",
        }).toString()}`,
      })
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("names what's wrong with an assigned category the network would refuse", async () => {
    const user = userEvent.setup();
    const ratings = [
      {
        category: "!Art",
        rating: 40,
        contributor_count: 1,
        rater_contribution: 40,
      },
    ];
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      ratingStats: ratings,
      repState: ratings.find((item) => item.category === category) ?? null,
    }));
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    await user.click(
      within(screen.getByRole("group", { name: "You assigned" })).getByRole(
        "button",
        { name: "!Art 40" }
      )
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Start with a letter or a number."
    );
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveValue("");
    expect(
      screen.queryByRole("button", { name: "Change category" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("takes an existing category with & - or _ from the chips", async () => {
    const user = userEvent.setup();
    const ratings = [
      {
        category: "Sci-Fi & Art_Design",
        rating: 40,
        contributor_count: 1,
        rater_contribution: 40,
      },
    ];
    mockAllocation.mockImplementation(({ category }) => ({
      ...allocation,
      ratingStats: ratings,
      repState: ratings.find((item) => item.category === category) ?? null,
    }));
    render(
      <UserPageRepNewRepSearch
        overview={null}
        profile={{ query: "recipient" } as ApiIdentity}
      />
    );
    await user.click(
      within(screen.getByRole("group", { name: "You assigned" })).getByRole(
        "button",
        { name: "Sci-Fi & Art_Design 40" }
      )
    );
    expect(
      screen.getByRole("textbox", { name: "Your total REP for this category" })
    ).toHaveValue("40");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(commonApiFetch).not.toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: expect.stringContaining("rep/categories/availability"),
      })
    );
  });
});
