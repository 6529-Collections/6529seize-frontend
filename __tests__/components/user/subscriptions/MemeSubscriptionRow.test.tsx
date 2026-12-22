import { AuthContext } from "@/components/auth/Auth";
import { commonApiPost } from "@/services/api/common-api";
import {
  createMockAuthContext,
  renderWithAuth,
} from "@/__tests__/utils/testContexts";
import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";
import MemeSubscriptionRow from "@/components/user/subscriptions/MemeSubscriptionRow";
import { useQuery } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn(),
  useQueryClient: () => ({
    invalidateQueries: jest.fn(),
  }),
}));

jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn(),
  commonApiPost: jest.fn(),
}));

const useQueryMock = useQuery as jest.Mock;

describe("MemeSubscriptionRow", () => {
  beforeEach(() => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (queryKey[0] === "consolidation-final-subscription") {
        return {
          data: {
            phase: "Phase 1",
            phase_position: 4,
            phase_subscriptions: 12,
            airdrop_address: "0xabc123",
            subscribed_count: 2,
          },
        };
      }

      return {
        data: null,
      };
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    [10, false, "Eligibility x10"],
    [null, true, "Eligibility pending"],
    [5, true, "Estimated airdrop ×5"],
  ] as const)(
    "displays the forecast for this row independently of the saved request",
    (count, estimate, label) => {
      renderWithAuth(
        <MemeSubscriptionRow
          profileKey="test-key"
          title="The Memes"
          subscription={{
            token_id: 478,
            contract: "0x123",
            consolidation_key: "test-key",
            subscribed: true,
            subscribed_count: 10,
            eligibility_count: count,
            eligibility_is_estimate: estimate,
          }}
          eligibilityCount={10}
          readonly={false}
          refresh={jest.fn()}
          first={false}
          date={null}
        />
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByRole("combobox")).toHaveValue("10");
      if (estimate) {
        expect(screen.getByText("Requested", { exact: true })).toBeVisible();
      }
      const quantity = screen.getByRole("combobox");
      if (estimate && count === 5) {
        expect(quantity).toHaveAccessibleDescription(
          "Your request is saved. Based on your current holdings, you’re on track to receive 5 of the 10."
        );
        expect(screen.getByRole("option", { name: "10" })).toBeEnabled();
      } else {
        expect(quantity).not.toHaveAttribute("aria-describedby");
        expect(
          screen.queryByText(/your request is saved/i)
        ).not.toBeInTheDocument();
      }
      expect(
        screen.queryByText("/ 10", { exact: true })
      ).not.toBeInTheDocument();
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it.each([true, false])(
    "keeps card 3's confirmed quantity when card 4 is next (read-only: %s)",
    (readonly) => {
      useQueryMock.mockReturnValue({ data: null });
      renderWithAuth(
        <MemeSubscriptionRow
          profileKey="test-key"
          title="The Memes"
          subscription={{
            token_id: 597,
            contract: "0x123",
            consolidation_key: "test-key",
            subscribed: true,
            subscribed_count: 10,
            eligibility_count: 10,
            eligibility_is_estimate: false,
          }}
          eligibilityCount={5}
          minting_today
          readonly={readonly}
          refresh={jest.fn()}
          first
          date={null}
        />
      );

      expect(screen.getByText("Eligibility x10")).toBeVisible();
      if (readonly) {
        expect(
          screen.getByRole("group", {
            name: "Subscription quantity for The Memes #597",
          })
        ).toHaveTextContent(/^10$/);
      } else {
        const quantity = screen.getByRole("combobox");
        expect(quantity).toBeDisabled();
        expect(quantity).toHaveValue("10");
      }
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it.each([true, false])(
    "shows the assigned mint-day count even when the next limit is one (visitor: %s)",
    (readonly) => {
      renderWithAuth(
        <MemeSubscriptionRow
          profileKey="test-key"
          title="The Memes"
          subscription={{
            token_id: 598,
            contract: "0x123",
            consolidation_key: "test-key",
            subscribed: true,
            subscribed_count: 7,
          }}
          eligibilityCount={1}
          minting_today
          readonly={readonly}
          refresh={jest.fn()}
          first
          date={null}
        />
      );
      if (readonly) {
        expect(
          screen.getByRole("group", {
            name: "Subscription quantity for The Memes #598",
          })
        ).toHaveTextContent(/^2$/);
      } else {
        const selector = screen.getByRole("combobox");
        expect(selector).toBeDisabled();
        expect(selector).toHaveValue("2");
      }
      expect(
        screen.queryByText("/ 1", { exact: true })
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "More" }));
      expect(screen.getByText("Subscription Count: x2")).toBeVisible();
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it("labels the saved request for visitors next to a different forecast", () => {
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{
          token_id: 478,
          contract: "0x123",
          consolidation_key: "test-key",
          subscribed: true,
          subscribed_count: 10,
          eligibility_count: 5,
          eligibility_is_estimate: true,
        }}
        eligibilityCount={10}
        readonly
        refresh={jest.fn()}
        first={false}
        date={null}
      />
    );
    expect(
      screen.getByRole("group", { name: /subscription quantity/i })
    ).toHaveTextContent("Requested 10");
    expect(screen.getByText("Estimated airdrop ×5")).toBeVisible();
    expect(
      screen.getByText(
        "Based on current holdings, the estimated airdrop is 5 of the 10 requested."
      )
    ).toBeVisible();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "keeps a saved request visible while the forecast is pending (estimate flag %s)",
    (estimate) => {
      renderWithAuth(
        <MemeSubscriptionRow
          profileKey="test-key"
          title="The Memes"
          subscription={{
            token_id: 478,
            contract: "0x123",
            consolidation_key: "test-key",
            subscribed: true,
            subscribed_count: 12,
            eligibility_count: null,
            eligibility_is_estimate: estimate,
          }}
          eligibilityCount={10}
          readonly={false}
          refresh={jest.fn()}
          first={false}
          date={null}
        />
      );
      expect(screen.getByText("Eligibility pending")).toBeVisible();
      expect(
        screen.getByRole("combobox", { name: /requested quantity/i })
      ).toHaveValue("12");
      expect(screen.getByRole("option", { name: "10" })).toBeEnabled();
      expect(screen.getByRole("option", { name: "12" })).toBeDisabled();
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it("shows a saved zero and lets the owner request one edition", async () => {
    jest.mocked(commonApiPost).mockResolvedValue({ count: 1 });
    const refresh = jest.fn();
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{
          token_id: 478,
          contract: "0x123",
          consolidation_key: "test-key",
          subscribed: true,
          subscribed_count: 0,
          eligibility_count: 1,
          eligibility_is_estimate: true,
        }}
        eligibilityCount={0}
        readonly={false}
        refresh={refresh}
        first={false}
        date={null}
      />,
      { requestAuth: jest.fn().mockResolvedValue({ success: true }) }
    );
    const quantity = screen.getByRole("combobox", {
      name: /requested quantity/i,
    });
    expect(quantity).toBeEnabled();
    expect(quantity).toHaveValue("0");
    expect(screen.getByRole("option", { name: "0" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "1" })).toBeEnabled();
    expect(commonApiPost).not.toHaveBeenCalled();

    fireEvent.change(quantity, { target: { value: "1" } });
    await waitFor(() => {
      expect(commonApiPost).toHaveBeenCalledWith({
        endpoint: "subscriptions/test-key/subscription-count",
        body: { contract: "0x123", token_id: 478, count: 1 },
        errorMode: "structured",
      });
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(quantity).toHaveValue("1");
    });
  });

  it("keeps a larger saved request visible and lets the owner select the higher estimate", async () => {
    jest.mocked(commonApiPost).mockResolvedValue({ count: 11 });
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{
          token_id: 478,
          contract: "0x123",
          consolidation_key: "test-key",
          subscribed: true,
          subscribed_count: 12,
          eligibility_count: 11,
          eligibility_is_estimate: true,
        }}
        eligibilityCount={10}
        readonly={false}
        refresh={jest.fn()}
        first={false}
        date={null}
      />,
      { requestAuth: jest.fn().mockResolvedValue({ success: true }) }
    );
    expect(screen.getByText("Estimated airdrop ×11")).toBeVisible();
    const quantity = screen.getByRole("combobox", {
      name: /requested quantity/i,
    });
    expect(quantity).toHaveAccessibleDescription(
      "Your request is saved. Based on your current holdings, you’re on track to receive 11 of the 12."
    );
    expect(quantity).toHaveValue("12");
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(12);
    expect(options[10]).toHaveTextContent("11");
    expect(options[10]).toBeEnabled();
    expect(options[11]).toHaveTextContent("12");
    expect(options[11]).toBeDisabled();
    expect(commonApiPost).not.toHaveBeenCalled();
    fireEvent.change(quantity, { target: { value: "11" } });
    await waitFor(() => {
      expect(commonApiPost).toHaveBeenCalledWith({
        endpoint: "subscriptions/test-key/subscription-count",
        body: { contract: "0x123", token_id: 478, count: 11 },
        errorMode: "structured",
      });
      expect(quantity).toBeEnabled();
      expect(quantity).toHaveValue("11");
      expect(quantity).not.toHaveAttribute("aria-describedby");
      expect(
        screen.queryByText(/your request is saved/i)
      ).not.toBeInTheDocument();
    });
  });

  it("shows a saved request above this card's eligibility until mint day", async () => {
    const update = createDeferredPromise<{ count: number }>();
    jest.mocked(commonApiPost).mockReturnValue(update.promise);
    const refresh = jest.fn();
    const row = (subscribedCount: number, mintingToday = false) => (
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{
          token_id: 597,
          contract: "0x123",
          consolidation_key: "test-key",
          subscribed: true,
          subscribed_count: subscribedCount,
          eligibility_count: 5,
          eligibility_is_estimate: false,
        }}
        eligibilityCount={10}
        minting_today={mintingToday}
        readonly={false}
        refresh={refresh}
        first={false}
        date={null}
      />
    );
    const { rerender } = renderWithAuth(row(5), {
      requestAuth: jest.fn().mockResolvedValue({ success: true }),
    });

    const quantity = screen.getByRole("combobox");
    const quantityName = "Requested quantity for The Memes #597";
    expect(quantity).toHaveValue("5");
    expect(quantity).toHaveAccessibleName(quantityName);
    expect(screen.getByText("Eligibility x5")).toBeVisible();
    fireEvent.change(quantity, { target: { value: "7" } });

    expect(quantity).toHaveValue("7");
    expect(quantity).toHaveAccessibleName(quantityName);
    expect(
      screen.queryByText("Requested", { exact: true })
    ).not.toBeInTheDocument();
    update.resolve({ count: 7 });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(quantity).toBeEnabled();
      expect(quantity).toHaveValue("7");
    });
    expect(commonApiPost).toHaveBeenCalledWith({
      endpoint: "subscriptions/test-key/subscription-count",
      body: { contract: "0x123", token_id: 597, count: 7 },
      errorMode: "structured",
    });
    expect(quantity).toHaveAccessibleName(
      "Requested quantity for The Memes #597"
    );

    rerender(row(7));
    expect(screen.getByRole("combobox")).toHaveValue("7");
    expect(screen.getByText("Eligibility x5")).toBeVisible();

    rerender(row(7, true));
    const mintDayQuantity = screen.getByRole("combobox");
    expect(mintDayQuantity).toBeDisabled();
    expect(mintDayQuantity).toHaveValue("5");
    expect(commonApiPost).toHaveBeenCalledTimes(1);
  });

  it("shows a visitor the same confirmed-card request and mint-day quantity as the owner", () => {
    const row = (mintingToday: boolean) => (
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{
          token_id: 597,
          contract: "0x123",
          consolidation_key: "test-key",
          subscribed: true,
          subscribed_count: 7,
          eligibility_count: 5,
          eligibility_is_estimate: false,
        }}
        eligibilityCount={10}
        minting_today={mintingToday}
        readonly
        refresh={jest.fn()}
        first={false}
        date={null}
      />
    );
    const { rerender } = renderWithAuth(row(false));
    const quantity = () =>
      screen.getByRole("group", {
        name: "Subscription quantity for The Memes #597",
      });

    expect(quantity()).toHaveTextContent("Requested 7");
    expect(screen.getByText("Eligibility x5")).toBeVisible();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    rerender(row(true));
    expect(quantity()).toHaveTextContent(/^5$/);
  });

  it.each(["coded", "old API"])(
    "refreshes eligibility on a %s rejection and restores the saved request",
    async (kind) => {
      const message =
        "Eligibility count for Meme #597 is 5. You cannot increase the subscription count beyond this limit.";
      jest.mocked(commonApiPost).mockRejectedValue(
        Object.assign(new Error(message), {
          status: 400,
          response: {
            body: {
              error: message,
              ...(kind === "coded" && { code: "OVER_ELIGIBILITY" }),
            },
          },
        })
      );
      const refresh = jest.fn();
      const row = (eligibilityCount: number) => (
        <MemeSubscriptionRow
          profileKey="test-key"
          title="The Memes"
          subscription={{
            token_id: 597,
            contract: "0x123",
            consolidation_key: "test-key",
            subscribed: true,
            subscribed_count: 7,
            eligibility_count: eligibilityCount,
          }}
          eligibilityCount={eligibilityCount}
          readonly={false}
          refresh={refresh}
          first={false}
          date={null}
        />
      );
      const { rerender } = renderWithAuth(row(10), {
        requestAuth: jest.fn().mockResolvedValue({ success: true }),
      });
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: "9" },
      });
      await waitFor(() => {
        expect(refresh).toHaveBeenCalledWith("eligibility");
        expect(screen.getByRole("combobox")).toHaveValue("7");
      });
      rerender(row(5));
      expect(screen.getByRole("combobox")).toHaveValue("7");
      expect(screen.getByText("Requested", { exact: true })).toBeVisible();
      expect(screen.getByRole("option", { name: "5" })).toBeEnabled();
      expect(screen.getByRole("option", { name: "7" })).toBeDisabled();
      expect(
        screen.queryByRole("option", { name: "9" })
      ).not.toBeInTheDocument();
      expect(commonApiPost).toHaveBeenCalledTimes(1);
    }
  );

  it("allows opt-in when only the target card has a positive estimate", async () => {
    jest.mocked(commonApiPost).mockResolvedValue({ subscribed: true });
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{
          token_id: 478,
          contract: "0x123",
          consolidation_key: "test-key",
          subscribed: false,
          subscribed_count: 1,
          eligibility_count: 3,
          eligibility_is_estimate: true,
        }}
        eligibilityCount={0}
        readonly={false}
        refresh={jest.fn()}
        first={false}
        date={null}
      />,
      { requestAuth: jest.fn().mockResolvedValue({ success: true }) }
    );
    expect(screen.getByText("Estimated airdrop ×3")).toBeVisible();
    const toggle = screen.getByRole("switch");
    expect(toggle).toBeEnabled();
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(commonApiPost).toHaveBeenCalledWith({
        endpoint: "subscriptions/test-key/subscription",
        body: { contract: "0x123", token_id: 478, subscribed: true },
      });
      expect(toggle).toBeChecked();
    });
  });

  it.each([
    { subscribed: true, label: "Subscribed" },
    { subscribed: false, label: "Not subscribed" },
  ])(
    "shows a non-interactive saved $label status to visitors",
    ({ subscribed, label }) => {
      const requestAuth = jest.fn();
      const refresh = jest.fn();
      render(
        <AuthContext.Provider value={createMockAuthContext({ requestAuth })}>
          <MemeSubscriptionRow
            profileKey="test-key"
            title="The Memes"
            subscription={{
              token_id: 478,
              contract: "0x123",
              consolidation_key: "test-key",
              subscribed,
              subscribed_count: 2,
            }}
            eligibilityCount={3}
            readonly
            refresh={refresh}
            first={false}
            date={null}
          />
        </AuthContext.Provider>
      );
      expect(screen.queryByRole("switch")).not.toBeInTheDocument();
      fireEvent.click(screen.getByText(label, { exact: true }));
      expect(requestAuth).not.toHaveBeenCalled();
      expect(commonApiPost).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
      if (subscribed) {
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        expect(
          screen.getByRole("group", {
            name: "Subscription quantity for The Memes #478",
          })
        ).toHaveTextContent("2 / 3");
        expect(screen.getByText("/ 3", { exact: true })).toBeVisible();
      }
    }
  );

  it("shows the subscribed compact view without toggle controls", () => {
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={
          {
            token_id: 478,
            contract: "0x123",
            subscribed: true,
            subscribed_count: 2,
          } as any
        }
        eligibilityCount={3}
        readonly
        refresh={jest.fn()}
        minting_today={false}
        first
        date={null}
        variant="compact"
        balanceLabel="0.1"
        subscribedView
      />
    );

    expect(screen.getByText("Subscribed")).toBeInTheDocument();
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Toggle subscription for The Memes #478/)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Select subscription quantity for The Memes/)
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Phase: Phase 1 - Subscription Position: 4 \/ 12/)
    ).toBeInTheDocument();
  });

  it("renders the compact balance label", () => {
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={
          {
            token_id: 478,
            contract: "0x123",
            subscribed: true,
            subscribed_count: 2,
          } as any
        }
        eligibilityCount={3}
        readonly
        refresh={jest.fn()}
        minting_today={false}
        first
        date={null}
        variant="compact"
        balanceLabel="0.5"
        subscribedView
      />
    );

    expect(screen.getByText("Balance")).toBeInTheDocument();
    expect(screen.getByText("0.5")).toBeInTheDocument();
  });

  it.each([true, false])(
    "toggles all mint-day More details without saving (visitor: %s)",
    (readonly) => {
      renderWithAuth(
        <MemeSubscriptionRow
          profileKey="test-key"
          title="The Memes"
          subscription={{
            token_id: 478,
            contract: "0x123",
            consolidation_key: "test-key",
            subscribed: true,
            subscribed_count: 2,
          }}
          eligibilityCount={3}
          readonly={readonly}
          refresh={jest.fn()}
          minting_today
          first
          date={null}
        />
      );
      const explanation = screen.queryByText(
        "No changes allowed on minting day",
        { exact: true }
      );
      if (readonly) expect(explanation).not.toBeInTheDocument();
      else {
        expect(screen.getByRole("switch")).toBeDisabled();
        expect(explanation).toBeVisible();
      }
      const more = screen.getByRole("button", { name: "More" });
      const details = document.getElementById(
        more.getAttribute("aria-controls")!
      );
      expect(more).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(more);
      expect(more).toHaveAttribute("aria-expanded", "true");
      for (const field of [
        "Phase: Phase 1",
        "Subscription Position: 4 / 12",
        "Airdrop Address: 0xabc123",
        "Subscription Count: x2",
      ]) {
        expect(details).toHaveTextContent(field);
      }
      fireEvent.click(more);
      expect(more).toHaveAttribute("aria-expanded", "false");
      if (!readonly) expect(screen.getByRole("switch")).toBeDisabled();
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it("disables retries for final subscription lookups", () => {
    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={
          {
            token_id: 478,
            contract: "0x123",
            subscribed: true,
            subscribed_count: 2,
          } as any
        }
        eligibilityCount={3}
        readonly
        refresh={jest.fn()}
        minting_today={false}
        first
        date={null}
      />
    );

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["consolidation-final-subscription", "test-key-0x123-478"],
        enabled: true,
        retry: false,
      })
    );
  });

  it("omits phase metadata when the final subscription is unavailable", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (queryKey[0] === "consolidation-final-subscription") {
        return { data: null };
      }

      return {
        data: null,
      };
    });

    renderWithAuth(
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={
          {
            token_id: 478,
            contract: "0x123",
            subscribed: true,
            subscribed_count: 2,
          } as any
        }
        eligibilityCount={3}
        readonly
        refresh={jest.fn()}
        minting_today={false}
        first
        date={null}
        variant="compact"
        balanceLabel="0.5"
        subscribedView
      />
    );

    expect(screen.queryByText(/Phase:/)).not.toBeInTheDocument();
  });
});

describe("Upcoming Drops allocation message", () => {
  it.each([
    { subscribed: true, published: true, final: null, show: true },
    { subscribed: false, published: true, final: null, show: false },
    { subscribed: true, published: false, final: null, show: false },
    {
      subscribed: true,
      published: true,
      final: { phase: null },
      show: false,
    },
    {
      subscribed: true,
      published: true,
      final: { phase: "Phase 1" },
      show: false,
    },
  ])(
    "renders the agreed state for %j",
    ({ subscribed, published, final, show }) => {
      useQueryMock.mockImplementation(({ queryKey }) => ({
        isSuccess: true,
        data:
          queryKey[0] === "consolidation-final-subscription"
            ? final && {
                ...final,
                phase_position: 1,
                phase_subscriptions: 10,
                airdrop_address: "0xabc123",
                subscribed_count: 1,
              }
            : { has_distribution: published, allocations: [] },
      }));
      renderWithAuth(
        <MemeSubscriptionRow
          profileKey="0xabc123"
          title="The Memes"
          subscription={{
            token_id: 548,
            contract: "0x123",
            consolidation_key: "0xabc123",
            subscribed,
            subscribed_count: 1,
          }}
          eligibilityCount={1}
          readonly
          refresh={jest.fn()}
          minting_today
          first
          date={null}
        />
      );
      expect(!!screen.queryByText("No subscription allocation")).toBe(show);
      if (!subscribed)
        expect(screen.queryByText(/Phase:/)).not.toBeInTheDocument();
      if (final?.phase && subscribed)
        expect(
          screen.getByText(/Subscription Position: 1 \/ 10/)
        ).toBeInTheDocument();
    }
  );
});

describe("Upcoming quantity eligibility changes", () => {
  const quantityName = "Requested quantity for The Memes #558";
  const subscription = {
    consolidation_key: "test-key",
    contract: "0x123",
    token_id: 558,
    subscribed: true,
    subscribed_count: 11,
  };
  const auth = createMockAuthContext({
    requestAuth: jest.fn(async () => ({ success: true })),
  });
  const row = (
    eligibilityCount: number,
    subscribedCount = 11,
    variant: "default" | "compact" = "default",
    readOnly = false,
    eligibilityBlocked = false
  ) => (
    <AuthContext.Provider value={auth}>
      <MemeSubscriptionRow
        profileKey="test-key"
        title="The Memes"
        subscription={{ ...subscription, subscribed_count: subscribedCount }}
        eligibilityCount={eligibilityCount}
        eligibilityBlocked={eligibilityBlocked}
        readonly={readOnly}
        refresh={jest.fn()}
        minting_today={false}
        first={false}
        date={null}
        variant={variant}
      />
    </AuthContext.Provider>
  );

  beforeEach(() => {
    jest.clearAllMocks();
    useQueryMock.mockReturnValue({ data: null });
  });

  it("shows visitors the saved request when eligibility falls and recovers", () => {
    const { rerender } = render(row(10, 11, "default", true));
    const quantity = screen.getByRole("group", {
      name: "Subscription quantity for The Memes #558",
    });
    expect(quantity).toHaveTextContent("Requested 11 / 10");
    rerender(row(12, 11, "default", true));
    expect(quantity).toHaveTextContent("11 / 12");
    rerender(row(0, 11, "default", true));
    expect(quantity).toHaveTextContent("0 / 0");
    rerender(row(12, 11, "default", true));
    expect(quantity).toHaveTextContent("11 / 12");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(commonApiPost).not.toHaveBeenCalled();
    expect(auth.requestAuth).not.toHaveBeenCalled();
  });

  it("restores the saved manual quantity after eligibility drops and recovers without posting", () => {
    const { rerender } = render(row(24));
    const selector = screen.getByRole("combobox", {
      name: quantityName,
    });
    expect(selector).toHaveValue("11");
    expect(screen.getByText("/ 24")).toBeVisible();
    rerender(row(10));
    expect(selector).toHaveAccessibleName(quantityName);
    expect(selector).toHaveValue("11");
    expect(screen.getByRole("option", { name: "11" })).toBeDisabled();
    expect(screen.getByText("Requested")).toBeVisible();
    expect(screen.getByText("/ 10")).toBeVisible();
    rerender(row(12));
    expect(selector).toHaveValue("11");
    expect(screen.getAllByRole("option")).toHaveLength(12);
    expect(screen.getByText("/ 12")).toBeVisible();
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it.each([5, 1])(
    "lets the owner replace 7 with the current limit of %i",
    async (limit) => {
      const update = createDeferredPromise<{ count: number }>();
      jest.mocked(commonApiPost).mockReturnValue(update.promise);
      const { rerender } = render(row(limit, 7));
      const selector = screen.getByRole("combobox", { name: quantityName });
      expect(selector).toHaveValue("7");
      expect(selector).toBeEnabled();
      expect(screen.getByText("Requested")).toBeVisible();
      expect(screen.getByRole("option", { name: "7" })).toBeDisabled();
      expect(screen.getByRole("option", { name: String(limit) })).toBeEnabled();
      expect(commonApiPost).not.toHaveBeenCalled();

      fireEvent.change(selector, { target: { value: String(limit) } });
      expect(selector).toHaveAccessibleName(quantityName);
      await waitFor(() =>
        expect(commonApiPost).toHaveBeenCalledWith({
          endpoint: "subscriptions/test-key/subscription-count",
          body: { contract: "0x123", token_id: 558, count: limit },
          errorMode: "structured",
        })
      );
      update.resolve({ count: limit });
      await waitFor(() =>
        expect(screen.queryByText("Requested")).not.toBeInTheDocument()
      );
      rerender(row(10, 7));
      expect(selector).toHaveAccessibleName(quantityName);
      expect(selector).toHaveValue(String(limit));
      expect(commonApiPost).toHaveBeenCalledTimes(1);
    }
  );

  it("keeps the global edit limit when the API omits forecasts", () => {
    const { rerender } = render(row(10, 10));
    const selector = screen.getByRole("combobox");
    expect(selector).toHaveValue("10");
    expect(screen.getByText("/ 10")).toBeVisible();
    expect(screen.getAllByRole("option")).toHaveLength(10);
    expect(screen.queryByText("Eligibility x10")).not.toBeInTheDocument();
    rerender(row(24, 24));
    expect(selector).toHaveValue("24");
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it.each(["default", "compact"] as const)(
    "disables the %s quantity selector at zero eligibility and restores the saved request",
    (variant) => {
      const { rerender } = render(row(24, 11, variant));
      const selector = screen.getByRole("combobox");
      rerender(row(0, 11, variant));
      expect(selector).toBeDisabled();
      expect(selector).toHaveValue("0");
      expect(screen.getAllByRole("option")).toHaveLength(1);
      rerender(row(12, 11, variant));
      expect(selector).toBeEnabled();
      expect(selector).toHaveValue("11");
      expect(commonApiPost).not.toHaveBeenCalled();
    }
  );

  it("keeps a focused quantity selector mounted and blocks edits while eligibility is refreshed", () => {
    const { rerender } = render(row(10, 7));
    const selector = screen.getByRole("combobox");
    act(() => selector.focus());

    rerender(row(10, 7, "default", false, true));
    expect(selector).toHaveFocus();
    expect(selector).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "9" })).toBeDisabled();
    fireEvent.change(selector, { target: { value: "9" } });
    expect(selector).toHaveValue("7");

    rerender(row(1, 7));
    expect(selector).toHaveFocus();
    expect(selector).toBeEnabled();
    expect(selector).toHaveValue("7");
    rerender(row(1, 1));
    expect(selector).toHaveAttribute("aria-disabled", "true");
    act(() => selector.blur());
    expect(selector).toBeDisabled();
    expect(commonApiPost).not.toHaveBeenCalled();
  });

  it("allows opting out while eligibility is unavailable and blocks opting back in", async () => {
    jest.mocked(commonApiPost).mockResolvedValue({ subscribed: false });
    const { rerender } = render(row(10, 7, "default", false, true));
    const toggle = screen.getByRole("switch");
    expect(toggle).toBeEnabled();
    expect(screen.getByRole("combobox")).toHaveAttribute(
      "aria-disabled",
      "true"
    );

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(commonApiPost).toHaveBeenCalledWith({
      endpoint: "subscriptions/test-key/subscription",
      body: { contract: "0x123", token_id: 558, subscribed: false },
    });
    expect(toggle).toBeDisabled();
    fireEvent.click(toggle);
    expect(commonApiPost).toHaveBeenCalledTimes(1);

    rerender(row(10, 7));
    expect(toggle).toBeEnabled();
  });

  it("uses the compact disabled appearance while saving without dropping focus", async () => {
    const update = createDeferredPromise<{ count: number }>();
    jest.mocked(commonApiPost).mockReturnValue(update.promise);
    render(row(10, 7, "compact"));
    const selector = screen.getByRole("combobox", {
      name: "Select subscription quantity for The Memes #558",
    });
    act(() => selector.focus());
    fireEvent.change(selector, { target: { value: "9" } });

    await waitFor(() => expect(commonApiPost).toHaveBeenCalledTimes(1));
    expect(selector).toHaveFocus();
    expect(selector).toHaveAttribute("aria-disabled", "true");
    expect(selector).toHaveClass(
      "aria-disabled:tw-text-iron-500",
      "aria-disabled:tw-cursor-not-allowed"
    );
    expect(screen.getByRole("option", { name: "8" })).toBeDisabled();

    await act(async () => update.resolve({ count: 9 }));
    expect(selector).toHaveFocus();
    expect(selector).not.toHaveAttribute("aria-disabled");
    expect(selector).toHaveValue("9");
  });

  it("posts a real manual selection after the automatic quantity increases", async () => {
    jest.mocked(commonApiPost).mockResolvedValue({ count: 11 });
    const { rerender } = render(row(24, 24));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "11" } });
    await waitFor(() =>
      expect(commonApiPost).toHaveBeenCalledWith({
        endpoint: "subscriptions/test-key/subscription-count",
        body: { contract: "0x123", token_id: 558, count: 11 },
        errorMode: "structured",
      })
    );
    await waitFor(() => expect(screen.getByRole("combobox")).toBeEnabled());
    // A lagging parent refresh must not replace the successful local selection.
    rerender(row(10, 24));
    expect(screen.getByRole("combobox")).toHaveValue("11");
    rerender(row(12, 24));
    expect(screen.getByRole("combobox")).toHaveValue("11");
    expect(commonApiPost).toHaveBeenCalledTimes(1);
  });

  it("restores the saved request after a failed manual update", async () => {
    jest
      .mocked(commonApiPost)
      .mockRejectedValue(new Error("Not enough balance"));
    render(row(10));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "9" } });
    await waitFor(() => expect(commonApiPost).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("combobox")).toBeEnabled());
    expect(screen.getByRole("combobox")).toHaveValue("11");
    expect(commonApiPost).toHaveBeenCalledWith({
      endpoint: "subscriptions/test-key/subscription-count",
      body: { contract: "0x123", token_id: 558, count: 9 },
      errorMode: "structured",
    });
    expect(commonApiPost).toHaveBeenCalledTimes(1);
  });
});
