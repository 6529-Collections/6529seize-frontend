import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { useChainRatingWriter } from "@/components/chain-identity/useChainRatingWriter";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import UserPageRepNewRepSearch from "@/components/user/rep/new-rep/UserPageRepNewRepSearch";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useRepAllocation } from "@/hooks/useRepAllocation";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";

jest.unmock("react-use");

jest.mock("@/hooks/useRepAllocation", () => ({
  useRepAllocation: jest.fn(),
}));
jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  useChainRatingWriter: jest.fn(() => null),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiPost: jest.fn(),
}));

const CATEGORY_HEADING = "That category name won't work";
const AI_FILTER = /AI filter/;

const rating = {
  category: "Respect",
  rating: 100,
  contributor_count: 1,
  rater_contribution: 20,
};

const setToast = jest.fn();

function Harness() {
  const auth = useContext(AuthContext);
  const queries = useContext(ReactQueryWrapperContext);
  return (
    <AuthContext
      value={{
        ...auth,
        setToast,
        requestAuth: async () => ({ success: true }),
      }}
    >
      <ReactQueryWrapperContext
        value={{ ...queries, onProfileRepModify: async () => {} }}
      >
        <UserPageRepNewRepSearch
          overview={null}
          profile={{ query: "recipient", handle: "recipient" } as ApiIdentity}
        />
      </ReactQueryWrapperContext>
    </AuthContext>
  );
}

async function saveNewAmount() {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Respect 20" }));
  const amount = screen.getByRole("textbox", {
    name: "Your total REP for this category",
  });
  await user.clear(amount);
  await user.type(amount, "35");
  await user.click(screen.getByRole("button", { name: "Save" }));
  return screen.findByRole("alert");
}

describe("Grant Rep save outcome", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useRepAllocation).mockReturnValue({
      repState: rating,
      ratingStats: [rating],
      heroAvailableRep: 100,
      proxyAvailableCredit: null,
      minMaxValues: { min: -120, max: 120 },
      isError: false,
      isFetching: false,
      retry: jest.fn(),
    });
    jest.mocked(commonApiFetch).mockResolvedValue([]);
    jest.mocked(useChainRatingWriter).mockReturnValue(null);
  });

  it("says a 6529 Network rating was sent and isn't final yet, not that the category was rejected", async () => {
    const chainWrite = jest.fn(async () => {
      throw new ChainOperationError(
        "timeout",
        "The change was sent but isn't final yet. Check again in a few minutes."
      );
    });
    jest.mocked(useChainRatingWriter).mockReturnValue(chainWrite);

    const alert = await saveNewAmount();

    expect(
      within(alert).getByRole("heading", { name: "REP sent, not final yet" })
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent(
      "The change was sent but isn't final yet. Check again in a few minutes."
    );
    expect(alert).not.toHaveTextContent(CATEGORY_HEADING);
    expect(within(alert).queryByText(AI_FILTER)).not.toBeInTheDocument();
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "warning",
        title: "REP sent, not final yet",
      })
    );
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("names the chain's refusal under a not-saved heading", async () => {
    const chainWrite = jest.fn(async () => {
      throw new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: SELF_RATING.",
        "SELF_RATING"
      );
    });
    jest.mocked(useChainRatingWriter).mockReturnValue(chainWrite);

    const alert = await saveNewAmount();

    expect(
      within(alert).getByRole("heading", {
        name: "Couldn't update this REP rating.",
      })
    ).toBeInTheDocument();
    expect(alert).not.toHaveTextContent(CATEGORY_HEADING);
    expect(within(alert).queryByText(AI_FILTER)).not.toBeInTheDocument();
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    );
  });

  it("shows 6529.io's own save failure under the not-saved heading", async () => {
    jest
      .mocked(commonApiPost)
      .mockRejectedValueOnce(new Error("Not enough REP left"));

    const alert = await saveNewAmount();

    expect(
      within(alert).getByRole("heading", {
        name: "Couldn't update this REP rating.",
      })
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent("Not enough REP left");
    expect(alert).not.toHaveTextContent(CATEGORY_HEADING);
    expect(within(alert).queryByText(AI_FILTER)).not.toBeInTheDocument();
  });
});
