import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { trialText } from "@/components/user/subscriptions/commitmentTrial.en-US";
import userEvent from "@testing-library/user-event";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { formatDecimalString } from "@/i18n/format";
import { t } from "@/i18n/messages";
import CommitmentTrial from "@/components/user/subscriptions/CommitmentTrial";
import {
  hasCommitmentTrial,
  loadTrial,
} from "@/components/user/subscriptions/commitmentTrialApi";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { getApiBase } from "@/services/api/api-endpoints";
import { getBrowserOrigin } from "@/config/appEnvironment";
import { publicEnv } from "@/config/env";
import { getWalletAddress } from "@/services/auth/auth.utils";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiPost: jest.fn(),
}));
jest.mock("@/services/api/api-endpoints", () => ({ getApiBase: jest.fn() }));
jest.mock("@/config/env", () => ({
  publicEnv: { BASE_ENDPOINT: "https://staging.6529.io" },
}));
jest.mock("@/config/appEnvironment", () => ({
  ...jest.requireActual("@/config/appEnvironment"),
  getBrowserOrigin: jest.fn(),
}));
jest.mock("@/services/auth/auth.utils", () => ({
  getWalletAddress: jest.fn(),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: mockAddress,
    hasValidWalletAuth: true,
  }),
}));

const wallet = "0x" + "a".repeat(40);
let mockAddress = wallet;
let mockLocale: (typeof MESSAGE_LOCALES)[number] = "en-US";
const get = jest.fn<Promise<unknown>, [unknown]>();
const post = jest.mocked(commonApiPost);
const cutoff = "2026-12-31T00:00:00.000Z";
const quote = {
  quote_id: "1".repeat(64),
  quantity: 1,
  cards: 39,
  plan: "COMMITTED",
  priority: true,
  max_cards: 626,
  current_season: 18,
  remaining_cards: 39,
  card_count: 39,
  price_wei: "65290000000000000",
  total_wei: "2546310000000000000",
  status: "AVAILABLE",
  cutoff_at: cutoff,
  expires_at: "2026-12-29T00:10:00.000Z",
  first_mint_at: "2027-01-01T15:40:00.000Z",
  last_mint_at: "2027-03-31T15:40:00.000Z",
  mint_dates: Array.from(
    { length: 90 },
    (_, n) => new Date(Date.UTC(2027, 0, 1 + n, 15, 40))
  )
    .filter((d) => [1, 3, 5].includes(d.getUTCDay()))
    .map((d) => d.toISOString()),
};
const preview = {
  simulation: true,
  wallet,
  quote,
  available_wei: "50000000000000000000",
};
const receipt = {
  simulation: true,
  wallet,
  id: "46c62e3c-e987-40f2-8e66-04a9d36131a2",
  confirmed_at: "2026-12-29T00:01:00.000Z",
  expires_at: "2026-12-30T00:01:00.000Z",
  remaining_wei: "47453690000000000000",
  quote,
};
const active = {
  ...preview,
  commitment: receipt,
  available_wei: receipt.remaining_wei,
  quote: { ...quote, status: "ALREADY_COMMITTED" },
};

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse("2026-12-29T00:00:00.000Z") });
  jest.resetAllMocks();
  mockAddress = wallet;
  mockLocale = "en-US";
  jest.mocked(getWalletAddress).mockImplementation(() => mockAddress);
  jest.mocked(getApiBase).mockReturnValue("https://api.staging.6529.io");
  jest.mocked(getBrowserOrigin).mockReturnValue("https://staging.6529.io");
  get.mockResolvedValue(preview);
  let paired = preview;
  jest.mocked(commonApiFetch).mockImplementation(async (request) => {
    if (
      request.params &&
      typeof request.params === "object" &&
      "plan" in request.params &&
      request.params.plan === "FLEXIBLE"
    ) {
      return {
        ...paired,
        quote: {
          ...paired.quote,
          plan: "FLEXIBLE",
          priority: false,
          status: "PREVIEW_ONLY",
        },
      };
    }
    paired = (await get(request)) as typeof preview;
    return paired;
  });
  post.mockResolvedValue(receipt);
});
afterEach(() => {
  jest.useRealTimers();
});
const review = async () =>
  fireEvent.click(await screen.findByRole("button", { name: "Review series" }));
const submit = () => screen.getByRole("button", { name: "Confirm trial" });
const agree = () => fireEvent.click(screen.getByRole("checkbox"));

it("keeps localized totals, dates and wallet direction for every browser locale", async () => {
  const ui = render(<CommitmentTrial />);
  await screen.findAllByText("2.54631 ETH");
  for (const locale of MESSAGE_LOCALES) {
    mockLocale = locale;
    ui.rerender(<CommitmentTrial />);
    expect(
      screen.getAllByText(
        t(locale, "subscriptions.coverage.balanceEth", {
          amount: formatDecimalString(locale, "2.54631"),
        }),
        { normalizer: (value) => value }
      )[0]
    ).toBeInTheDocument();
    expect(screen.getByText(wallet)).toHaveAttribute("dir", "ltr");
    expect(
      screen.getByLabelText(trialText["subscriptions.trial.quantity"])
    ).toBeInTheDocument();
    expect(screen.getByText(wallet).closest("[lang]")).toHaveAttribute(
      "lang",
      "en-US"
    );
    const dates = ui.container.querySelectorAll("time");
    expect(dates).toHaveLength(4);
    for (const date of dates) expect(date).toHaveAttribute("lang", locale);
    expect(ui.container.textContent).not.toMatch(/\{\w+\}/u);
  }
});

it("restores keyboard focus during review, expiry, status recovery and reset", async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  get.mockResolvedValueOnce(preview).mockResolvedValueOnce({
    ...preview,
    quote: { ...quote, expires_at: "2026-12-29T00:20:00.000Z" },
  });
  post.mockResolvedValueOnce({
    ...receipt,
    quote: { ...quote, expires_at: "2026-12-29T00:20:00.000Z" },
  });
  render(<CommitmentTrial />);
  const start = await screen.findByRole("button", {
    name: "Review series",
  });
  start.focus();
  await user.keyboard("{Enter}");
  await user.tab();
  expect(screen.getByRole("checkbox")).toHaveFocus();
  act(() => jest.advanceTimersByTime(600001));
  expect(
    screen.getByRole("button", { name: "Check trial status" })
  ).toHaveFocus();
  await user.keyboard("{Enter}");
  const choices = screen.getByRole("heading", { level: 3 });
  expect(choices).toHaveFocus();
  const current = await screen.findByRole("button", {
    name: "Review series",
  });
  current.focus();
  await user.keyboard("{Enter}");
  await user.tab();
  await user.keyboard(" ");
  await user.tab();
  await user.tab();
  expect(submit()).toHaveFocus();
  await user.keyboard("{Enter}");
  await screen.findByText("Series trial saved");
  expect(choices).toHaveFocus();
  await user.tab();
  expect(screen.getByRole("button", { name: "Reset trial" })).toHaveFocus();
  await user.keyboard("{Enter}");
  await user.tab();
  expect(screen.getByRole("button", { name: "Keep receipt" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(choices).toHaveFocus();
});

it("leaves focus outside the trial alone when a quote expires", async () => {
  render(
    <>
      <CommitmentTrial />
      <button type="button">Outside</button>
    </>
  );
  await review();
  const outside = screen.getByRole("button", { name: "Outside" });
  outside.focus();
  act(() => jest.advanceTimersByTime(600001));
  expect(outside).toHaveFocus();
});

it("requires the staging build, browser and API together", () => {
  expect(hasCommitmentTrial()).toBe(true);
  jest.mocked(getBrowserOrigin).mockReturnValueOnce("https://6529.io");
  expect(hasCommitmentTrial()).toBe(false);
  jest.mocked(getApiBase).mockReturnValueOnce("https://api.6529.io");
  expect(hasCommitmentTrial()).toBe(false);
  const original = publicEnv.BASE_ENDPOINT;
  try {
    Object.assign(publicEnv, { BASE_ENDPOINT: "https://6529.io" });
    expect(hasCommitmentTrial()).toBe(false);
  } finally {
    Object.assign(publicEnv, { BASE_ENDPOINT: original });
  }
});

it("counts distinct cards at acceptance, including when the wallet later loads its receipt", async () => {
  const shortQuote = {
    ...quote,
    quote_id: "b".repeat(64),
    quantity: 2,
    cards: 38,
    priority: false,
    remaining_cards: 22,
    card_count: 38,
    total_wei: "4962040000000000000",
    cutoff_at: "2027-02-02T00:00:00.000Z",
    first_mint_at: "2027-02-03T15:40:00.000Z",
    last_mint_at: "2027-04-30T15:40:00.000Z",
    mint_dates: Array.from(
      { length: 89 },
      (_, n) => new Date(Date.UTC(2027, 1, 3 + n, 15, 40))
    )
      .filter((d) => [1, 3, 5].includes(d.getUTCDay()))
      .map((d) => d.toISOString()),
  };
  const shortReceipt = {
    ...receipt,
    quote: shortQuote,
    remaining_wei: "45037960000000000000",
  };
  get
    .mockResolvedValueOnce(preview)
    .mockResolvedValueOnce({ ...preview, quote: shortQuote });
  post.mockResolvedValueOnce(shortReceipt);
  const ui = render(<CommitmentTrial />);
  expect(screen.queryByText(/priority by the start/u)).toBeNull();
  await screen.findAllByText("2.54631 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "1 × 39 cards = 39 copies"
  );
  expect(
    screen.getByText(/priority by the start of Phase 1/u)
  ).toBeInTheDocument();
  const live = screen.getByRole("status");
  fireEvent.click(screen.getByRole("button", { name: "2" }));
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  fireEvent.change(screen.getByLabelText(/Number of cards/u), {
    target: { value: "38" },
  });
  expect(screen.getByRole("status")).toBe(live);
  expect(live).not.toHaveTextContent("2.54631 ETH");
  expect(screen.queryByText(/priority by the start/u)).toBeNull();
  await screen.findAllByText("4.96204 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "2 × 38 cards = 76 copies"
  );
  expect(screen.getByRole("status")).toBe(live);
  expect(live).toHaveTextContent("4.96204 ETH");
  expect(live).not.toHaveTextContent("priority");
  expect(screen.queryByText("Recommended")).toBeNull();
  expect(screen.getByText("0.13058 ETH")).toBeInTheDocument();
  const noPriority = () =>
    expect(
      screen.getByText(/no added priority, even within your phase/u)
    ).toBeInTheDocument();
  noPriority();
  await review();
  noPriority();
  agree();
  fireEvent.click(submit());
  await screen.findByText("Series trial saved");
  noPriority();
  ui.unmount();
  get.mockResolvedValueOnce({
    ...active,
    commitment: shortReceipt,
    available_wei: shortReceipt.remaining_wei,
  });
  render(<CommitmentTrial />);
  await screen.findByText("Current test receipt for this wallet");
  noPriority();
});

it("replaces a pending quote with the selected quantity and confirms the full order once", async () => {
  const multiple = {
    ...quote,
    quote_id: "a".repeat(64),
    quantity: 3,
    total_wei: "7638930000000000000",
  };
  const order = {
    ...receipt,
    quote: multiple,
    remaining_wei: "42361070000000000000",
  };
  get
    .mockResolvedValueOnce(preview)
    .mockResolvedValueOnce({ ...preview, quote: multiple });
  post.mockResolvedValueOnce(order);
  render(<CommitmentTrial />);
  await screen.findAllByText("2.54631 ETH");
  expect(screen.getByRole("link", { name: "Live settings" })).toHaveAttribute(
    "href",
    "#profile-subscriptions"
  );
  expect(screen.getByText("Recommended")).toBeInTheDocument();
  expect(screen.getByText(/Simulation only/u)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Next 39 cards", pressed: true })
  ).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
  const plus = screen.getByRole("button", { name: "Add one copy per card" });
  fireEvent.click(plus);
  fireEvent.click(plus);
  expect(screen.queryByText("2.54631 ETH")).toBeNull();
  expect(screen.queryByRole("button", { name: "Review series" })).toBeNull();
  await screen.findAllByText("7.63893 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "3 × 39 cards = 117 copies"
  );
  expect(get).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: { plan: "COMMITTED", cards: "39", quantity: "3" },
    })
  );
  await review();
  expect(screen.getByText("42.36107 ETH")).toBeInTheDocument();
  expect(submit()).toBeDisabled();
  agree();
  fireEvent.click(submit());
  await screen.findByText("Series trial saved");
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0]?.[0].body).toMatchObject({
    quote_id: multiple.quote_id,
    quantity: 3,
    cards: 39,
  });
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("keeps quantities between 1 and 999 and lets the stepper repair invalid edits", async () => {
  render(<CommitmentTrial />);
  await screen.findAllByText("2.54631 ETH");
  const field = screen.getByLabelText("Copies per card");
  const minus = screen.getByRole("button", {
    name: "Remove one copy per card",
  });
  const plus = screen.getByRole("button", { name: "Add one copy per card" });
  expect(minus).toBeDisabled();
  fireEvent.change(field, { target: { value: "999" } });
  expect(plus).toBeDisabled();
  fireEvent.click(minus);
  expect(field).toHaveValue("998");
  fireEvent.change(field, { target: { value: "" } });
  expect(field).toHaveAttribute("aria-invalid", "true");
  fireEvent.click(plus);
  expect(field).toHaveValue("1");
  await screen.findAllByText("2.54631 ETH");
  expect(post).not.toHaveBeenCalled();
});

it("reviews the exact UTC window and test balance before saving one trial, then requires reset consent", async () => {
  render(<CommitmentTrial />);
  await screen.findAllByText("2.54631 ETH");
  expect(screen.getByText("47.45369 ETH")).toBeInTheDocument();
  expect(screen.getAllByText(/2027.*15:40 UTC/u)).toHaveLength(2);
  await review();
  expect(submit()).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
  agree();
  fireEvent.click(submit());
  fireEvent.click(submit());
  await screen.findByText("Series trial saved");
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: "subscriptions/committed/confirm",
      body: {
        quote_id: quote.quote_id,
        quantity: 1,
        cards: 39,
        accept_terms: true,
        idempotency_key: expect.any(String),
      },
    })
  );
  fireEvent.click(screen.getByRole("button", { name: "Reset trial" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep receipt" }));
  expect(post).toHaveBeenCalledTimes(1);
  post.mockResolvedValueOnce({ reset: true });
  fireEvent.click(screen.getByRole("button", { name: "Reset trial" }));
  fireEvent.click(screen.getByRole("button", { name: "Clear test receipt" }));
  await screen.findByRole("button", { name: "Review series" });
  expect(post).toHaveBeenLastCalledWith(
    expect.objectContaining({
      endpoint: "subscriptions/committed/reset",
      body: { commitment_id: receipt.id },
    })
  );
});

it("rejects malformed inputs, clears consent on edits and never sends a charge for insufficient credit", async () => {
  render(<CommitmentTrial />);
  await review();
  agree();
  fireEvent.click(screen.getByRole("button", { name: "Edit choices" }));
  const field = screen.getByLabelText("Copies per card");
  for (const value of [
    "",
    "0",
    "1000",
    "1e1",
    "0.9999999999999999999",
    "1.00000000000000001",
    " 3",
    "3.5",
    "-1",
  ]) {
    fireEvent.change(field, { target: { value } });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("button", { name: "Review series" })).toBeNull();
  }
  get.mockResolvedValueOnce({
    ...preview,
    quote: {
      ...quote,
      quantity: 100,
      total_wei: "254631000000000000000",
      status: "INSUFFICIENT_BALANCE",
    },
  });
  fireEvent.change(field, { target: { value: "100" } });
  await screen.findByText("Series shortfall");
  expect(screen.queryByRole("button", { name: "Review series" })).toBeNull();
  fireEvent.change(field, { target: { value: "1" } });
  await review();
  expect(submit()).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
});

it("checks status after a lost confirmation instead of resubmitting", async () => {
  post.mockRejectedValueOnce(new Error("unknown"));
  get.mockResolvedValueOnce(preview).mockResolvedValueOnce(active);
  render(<CommitmentTrial />);
  await review();
  agree();
  fireEvent.click(submit());
  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "Confirm trial" })).toBeNull();
  const check = screen.getByRole("button", { name: "Check trial status" });
  check.focus();
  fireEvent.click(check);
  expect(screen.getByRole("heading", { level: 3 })).toHaveFocus();
  await screen.findByText("Series trial saved");
  expect(post).toHaveBeenCalledTimes(1);
});

it("shows another receipt as wallet status without claiming the lost request succeeded", async () => {
  post.mockRejectedValueOnce(new Error("timeout"));
  get.mockResolvedValueOnce(preview).mockResolvedValueOnce({
    ...active,
    commitment: { ...receipt, quote: { ...quote, quote_id: "2".repeat(64) } },
  });
  render(<CommitmentTrial />);
  await review();
  agree();
  fireEvent.click(submit());
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Check trial status" }));
  await screen.findByText("Current test receipt for this wallet");
  expect(screen.queryByText("Series trial saved")).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});

it("requires the same intent key when retrying the same available quote after a timeout", async () => {
  post.mockReturnValueOnce(new Promise(() => undefined));
  render(<CommitmentTrial />);
  await review();
  agree();
  fireEvent.click(submit());
  act(() => jest.advanceTimersByTime(20001));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Check trial status" }));
  await review();
  expect(submit()).toBeDisabled();
  agree();
  fireEvent.click(submit());
  await screen.findByText("Series trial saved");
  expect(post.mock.calls[1]?.[0].body).toEqual(post.mock.calls[0]?.[0].body);
});

it("requires new consent and a new intent when a timed-out trial returns a fresh quote", async () => {
  const refreshed = {
    ...quote,
    quote_id: "3".repeat(64),
    expires_at: "2026-12-29T00:10:20.000Z",
  };
  get
    .mockResolvedValueOnce(preview)
    .mockResolvedValueOnce({ ...preview, quote: refreshed });
  post
    .mockReturnValueOnce(new Promise(() => undefined))
    .mockResolvedValueOnce({ ...receipt, quote: refreshed });
  render(<CommitmentTrial />);
  await review();
  agree();
  fireEvent.click(submit());
  act(() => jest.advanceTimersByTime(20001));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Check trial status" }));
  await review();
  expect(submit()).toBeDisabled();
  expect(post).toHaveBeenCalledTimes(1);
  agree();
  fireEvent.click(submit());
  await screen.findByText("Series trial saved");
  const first = post.mock.calls[0]?.[0].body;
  const second = post.mock.calls[1]?.[0].body;
  expect(first).toMatchObject({
    quote_id: quote.quote_id,
    idempotency_key: expect.any(String),
  });
  expect(second).toMatchObject({
    quote_id: refreshed.quote_id,
    idempotency_key: expect.any(String),
  });
  expect(second).not.toMatchObject({
    idempotency_key: (first as { idempotency_key: string }).idempotency_key,
  });
});

it("invalidates stale consent on expiry or wallet switch", async () => {
  const ui = render(<CommitmentTrial />);
  await review();
  agree();
  act(() => jest.advanceTimersByTime(600001));
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByText(/quote expired/u)).toBeInTheDocument();
  mockAddress = "0x" + "b".repeat(40);
  ui.rerender(<CommitmentTrial />);
  expect(screen.queryByText(wallet)).toBeNull();
  await screen.findByRole("alert");
  expect(post).not.toHaveBeenCalled();
});

it("keeps a pending confirm authoritative if the quote expires while saving", async () => {
  let resolve!: (value: typeof receipt) => void;
  post.mockReturnValueOnce(
    new Promise((r) => {
      resolve = r;
    })
  );
  render(<CommitmentTrial />);
  await review();
  agree();
  act(() => jest.advanceTimersByTime(595000));
  fireEvent.click(submit());
  act(() => jest.advanceTimersByTime(5100));
  expect(
    screen.queryByRole("button", { name: "Check trial status" })
  ).toBeNull();
  resolve(receipt);
  await screen.findByText("Series trial saved");
});

it("rejects malformed or cross-account terms", async () => {
  for (const data of [
    { ...preview, simulation: false },
    { ...active, commitment: { ...receipt, confirmed_at: quote.expires_at } },
    { ...active, commitment: { ...receipt, expires_at: receipt.confirmed_at } },
    { ...active, commitment: { ...receipt, quote: active.quote } },
    { ...active, available_wei: "0" },
    { ...preview, wallet: "0x" + "b".repeat(40) },
    ...[
      { total_wei: "1" },
      { priority: false },
      { plan: "FLEXIBLE" },
      { seasons: 4 },
      { first_mint_at: "2026-01-01T00:00:00.000Z" },
      { mint_dates: [] },
      { status: "ALREADY_COMMITTED" },
    ].map((change) => ({ ...preview, quote: { ...quote, ...change } })),
  ]) {
    get.mockResolvedValueOnce(data);
    await expect(
      loadTrial(
        wallet,
        { quantity: 1, cards: 39 },
        new AbortController().signal,
        false
      )
    ).rejects.toThrow();
  }
});

it("blocks success for mismatched receipt terms", async () => {
  post.mockResolvedValueOnce({ ...receipt, quote: { ...quote, seasons: 4 } });
  render(<CommitmentTrial />);
  await review();
  agree();
  fireEvent.click(submit());
  await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  expect(screen.queryByText("Series trial saved")).toBeNull();
});

const startDates = Array.from(
  { length: 1461 },
  (_, i) => new Date(Date.UTC(2027, 0, i + 1, 15, 40))
)
  .filter((d) => [1, 3, 5].includes(d.getUTCDay()))
  .map((d) => d.toISOString());
function rangeQuote(
  selector: { seasons: number } | { season_number: number } | { cards: number },
  n: number,
  quantity: number
) {
  const total = BigInt(quote.price_wei) * BigInt(n * quantity);
  const mint_dates = startDates.slice(0, n);
  const { cards: _cards, ...base } = quote;
  return {
    ...base,
    ...selector,
    card_count: n,
    quantity,
    priority: n >= 39,
    mint_dates,
    last_mint_at: mint_dates.at(-1),
    total_wei: String(total),
    status:
      total > BigInt(preview.available_wei)
        ? "INSUFFICIENT_BALANCE"
        : "AVAILABLE",
  };
}
const clickButton = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

it("compares equal quantities and dates on both plans and allows review without funding large orders", async () => {
  render(<CommitmentTrial />);
  await screen.findByRole("button", { name: "Review series" });
  for (const [copies, term, seasons, cards, total] of [
    [5, "1 year", 4, 157, "51.25265 ETH"],
    [5, "1 epoch", 16, 626, "204.3577 ETH"],
    [50, "1 year", 4, 157, "512.5265 ETH"],
  ] as const) {
    get.mockResolvedValueOnce({
      ...preview,
      quote: rangeQuote({ seasons }, cards, copies),
    });
    clickButton(String(copies));
    clickButton(term);
    await screen.findByRole("button", { name: "Review cost only" });
    expect(screen.getByRole("status")).toHaveTextContent(total);
    expect(
      screen.getByRole("heading", { name: "Auto-mint" }).parentElement
        ?.parentElement
    ).toHaveTextContent(total);
    expect(screen.queryByText("Recommended")).toBeNull();
    for (const plan of ["COMMITTED", "FLEXIBLE"])
      expect(commonApiFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          params: { plan, seasons: String(seasons), quantity: String(copies) },
        })
      );
    clickButton("Review cost only");
    expect(screen.getByText(/balance can’t cover/u)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Confirm trial" })).toBeNull();
    expect(screen.queryByRole("button", { name: /top up/iu })).toBeNull();
    clickButton("Edit choices");
  }
  expect(post).not.toHaveBeenCalled();
});

it("quotes Next 5 without priority and explicitly re-quotes 39 before consent", async () => {
  render(<CommitmentTrial />);
  await screen.findByRole("button", { name: "Review series" });
  get.mockResolvedValueOnce({
    ...preview,
    quote: rangeQuote({ cards: 5 }, 5, 2),
  });
  clickButton("2");
  clickButton("Next 5 cards");
  await screen.findByText("4.43972 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "2 × 5 cards = 10 copies"
  );
  expect(screen.queryByText("Recommended")).toBeNull();
  get.mockResolvedValueOnce({
    ...preview,
    quote: rangeQuote({ cards: 39 }, 39, 2),
  });
  clickButton("Preview 39 cards");
  expect(screen.queryByRole("button", { name: "Review series" })).toBeNull();
  await screen.findByText("Recommended");
  expect(screen.getByRole("status")).toHaveTextContent(
    "2 × 39 cards = 78 copies"
  );
  await review();
  expect(submit()).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
});

it("requires explicit card counts and distinct named and rolling season ranges", async () => {
  render(<CommitmentTrial />);
  await screen.findByRole("button", { name: "Review series" });
  clickButton("Custom");
  const cards = screen.getByLabelText(/Number of cards/u);
  for (const value of ["0", "1.0", "1e2", "627"]) {
    fireEvent.change(cards, { target: { value } });
    expect(cards).toHaveAttribute("aria-invalid", "true");
  }
  get.mockResolvedValueOnce({
    ...preview,
    quote: { ...rangeQuote({ cards: 1 }, 1, 1), max_cards: 627 },
  });
  fireEvent.change(cards, { target: { value: "1" } });
  await screen.findByRole("button", { name: "Review series" });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(300);
  });
  expect(get).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("status")).toHaveTextContent("1 × 1 card = 1 copy");
  get.mockResolvedValueOnce({
    ...preview,
    quote: rangeQuote({ season_number: 18 }, 39, 1),
  });
  clickButton("Rest of SZN 18");
  await screen.findByText("Recommended");
  expect(get).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: { plan: "COMMITTED", quantity: "1", season_number: "18" },
    })
  );
  clickButton("Rolling seasons");
  const seasons = screen.getByLabelText(/Seasons/u);
  fireEvent.change(seasons, { target: { value: "17" } });
  expect(seasons).toHaveAttribute("aria-invalid", "true");
  get.mockResolvedValueOnce({
    ...preview,
    quote: rangeQuote({ seasons: 2 }, 78, 1),
  });
  fireEvent.change(seasons, { target: { value: "2" } });
  await screen.findByRole("button", { name: "Review series" });
  expect(screen.getByRole("status")).toHaveTextContent(
    "1 × 78 cards = 78 copies"
  );
  expect(post).not.toHaveBeenCalled();
});

it("does not approve mismatched preview plans, calendar, prices, priority or cutoff", async () => {
  const flex = {
    ...quote,
    plan: "FLEXIBLE",
    priority: false,
    status: "PREVIEW_ONLY",
  };
  for (const patch of [
    { plan: "COMMITTED" },
    { priority: true },
    { cutoff_at: "2026-12-30T00:00:00.000Z" },
    { price_wei: "1", total_wei: "39" },
    { remaining_cards: 24 },
    {
      mint_dates: quote.mint_dates.map((v, i) =>
        i === 1 ? v.replace("15:40", "16:40") : v
      ),
    },
  ]) {
    jest
      .mocked(commonApiFetch)
      .mockResolvedValueOnce(preview)
      .mockResolvedValueOnce({ ...preview, quote: { ...flex, ...patch } });
    await expect(
      loadTrial(
        wallet,
        { quantity: 1, cards: 39 },
        new AbortController().signal,
        false
      )
    ).rejects.toThrow();
  }
  expect(post).not.toHaveBeenCalled();
});

it("loads a legacy 38-card receipt without a new priority claim or a second order", async () => {
  const mint_dates = quote.mint_dates.slice(0, 38);
  const legacy = {
    seasons: 1,
    quantity: 1,
    quote_id: quote.quote_id,
    status: "AVAILABLE",
    mint_dates,
    card_count: 38,
    total_wei: "2481020000000000000",
    price_wei: quote.price_wei,
    cutoff_at: cutoff,
    expires_at: quote.expires_at,
    first_mint_at: mint_dates[0],
    last_mint_at: mint_dates.at(-1),
  };
  const remaining_wei = String(
    BigInt(preview.available_wei) - BigInt(legacy.total_wei)
  );
  get.mockResolvedValueOnce({
    ...active,
    available_wei: remaining_wei,
    commitment: { ...receipt, remaining_wei, quote: legacy },
  });
  render(<CommitmentTrial />);
  await screen.findByText("Current test receipt for this wallet");
  expect(screen.getByText(/no added priority/u)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Review series" })).toBeNull();
  expect(commonApiFetch).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
});

it("keeps a short quote on expiry and recovers an uncertain write without upgrading the selection", async () => {
  const short = rangeQuote({ cards: 5 }, 5, 2);
  get
    .mockResolvedValueOnce(preview)
    .mockResolvedValueOnce({ ...preview, quote: short });
  render(<CommitmentTrial />);
  await screen.findByRole("button", { name: "Review series" });
  clickButton("Next 5 cards");
  clickButton("2");
  await review();
  agree();
  act(() => jest.advanceTimersByTime(600001));
  const updated = {
    ...short,
    expires_at: "2026-12-29T00:20:00.000Z",
    quote_id: "3".repeat(64),
  };
  get.mockResolvedValueOnce({ ...preview, quote: updated });
  clickButton("Check trial status");
  await review();
  expect(submit()).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent(
    "2 × 5 cards = 10 copies"
  );
  post.mockRejectedValueOnce(new Error("unknown"));
  agree();
  fireEvent.click(submit());
  await screen.findByRole("alert");
  get
    .mockResolvedValueOnce({
      ...preview,
      quote: { ...quote, expires_at: updated.expires_at },
    })
    .mockResolvedValueOnce({ ...preview, quote: updated });
  clickButton("Check trial status");
  await review();
  expect(get.mock.calls.slice(-2).map(([call]) => call)).toMatchObject([
    { params: { cards: "39", quantity: "1" } },
    { params: { cards: "5", quantity: "2" } },
  ]);
  expect(submit()).toBeDisabled();
  expect(post).toHaveBeenCalledTimes(1);
});

it("never replaces a closed named season on retry without a new selection", async () => {
  render(<CommitmentTrial />);
  await screen.findByRole("button", { name: "Review series" });
  clickButton("Custom");
  get.mockResolvedValueOnce({
    ...preview,
    quote: rangeQuote({ season_number: 18 }, 39, 1),
  });
  clickButton("Rest of SZN 18");
  await review();
  act(() => jest.advanceTimersByTime(600001));
  get.mockRejectedValueOnce(new Error("season closed")).mockResolvedValueOnce({
    ...preview,
    quote: { ...quote, remaining_cards: 0 },
  });
  clickButton("Check trial status");
  await screen.findByText("That season has closed. Choose a new range.");
  expect(get).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: { cards: "39", quantity: "1", plan: "COMMITTED" },
    })
  );
  expect(screen.queryByRole("button", { name: "Review series" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Rest of SZN 18" })).toBeNull();
  expect(screen.getByRole("button", { name: "Next SZN 19" })).toHaveAttribute(
    "aria-pressed",
    "false"
  );
  get.mockResolvedValueOnce({
    ...preview,
    quote: {
      ...rangeQuote({ season_number: 19 }, 39, 1),
      remaining_cards: 0,
      expires_at: "2026-12-29T00:20:00.000Z",
    },
  });
  clickButton("Next SZN 19");
  await review();
  expect(submit()).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
});

it("uses the earlier preview expiration before accepting a series", async () => {
  jest
    .mocked(commonApiFetch)
    .mockResolvedValueOnce(preview)
    .mockResolvedValueOnce({
      ...preview,
      quote: {
        ...quote,
        plan: "FLEXIBLE",
        priority: false,
        status: "PREVIEW_ONLY",
        expires_at: "2026-12-29T00:02:00.000Z",
      },
    });
  render(<CommitmentTrial />);
  await review();
  agree();
  act(() => jest.advanceTimersByTime(120000));
  expect(screen.queryByRole("button", { name: "Confirm trial" })).toBeNull();
  expect(screen.getByText(/quote expired/u)).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});
