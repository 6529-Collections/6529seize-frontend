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
  previewTrial,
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
const get = jest.mocked(commonApiFetch);
const post = jest.mocked(commonApiPost);
const cutoff = "2026-12-31T00:00:00.000Z";
const quote = {
  quote_id: "1".repeat(64),
  quantity: 1,
  seasons: 1,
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
  post.mockResolvedValue(receipt);
});
afterEach(() => {
  jest.useRealTimers();
});
const review = async () =>
  fireEvent.click(
    await screen.findByRole("button", { name: "Review commitment" })
  );
const submit = () => screen.getByRole("button", { name: "Confirm trial" });
const agree = () => fireEvent.click(screen.getByRole("checkbox"));

it("keeps localized totals, dates and wallet direction for every browser locale", async () => {
  const ui = render(<CommitmentTrial />);
  await screen.findByText("2.54631 ETH");
  for (const locale of MESSAGE_LOCALES) {
    mockLocale = locale;
    ui.rerender(<CommitmentTrial />);
    expect(
      screen.getByText(
        t(locale, "subscriptions.coverage.balanceEth", {
          amount: formatDecimalString(locale, "2.54631"),
        }),
        { normalizer: (value) => value }
      )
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
    name: "Review commitment",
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
    name: "Review commitment",
  });
  current.focus();
  await user.keyboard("{Enter}");
  await user.tab();
  await user.keyboard(" ");
  await user.tab();
  await user.tab();
  expect(submit()).toHaveFocus();
  await user.keyboard("{Enter}");
  await screen.findByText("Test commitment saved");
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
  await screen.findByText("2.54631 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "1 × 39 cards = 39 copies"
  );
  expect(
    screen.getByText(/priority by the start of Phase 1/u)
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Add one copy per card" })
  );
  expect(screen.queryByText(/priority by the start/u)).toBeNull();
  await screen.findByText("4.96204 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "2 × 38 cards = 76 copies"
  );
  const noPriority = () =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "no added priority, even within your phase"
    );
  noPriority();
  await review();
  noPriority();
  agree();
  fireEvent.click(submit());
  await screen.findByText("Test commitment saved");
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
  await screen.findByText("2.54631 ETH");
  expect(screen.getByRole("link", { name: "Flexible" })).toHaveAttribute(
    "href",
    "#profile-subscriptions"
  );
  expect(screen.getByText("Recommended")).toBeInTheDocument();
  expect(screen.getByText(/Simulation only/u)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "3 months", pressed: true })
  ).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
  const plus = screen.getByRole("button", { name: "Add one copy per card" });
  fireEvent.click(plus);
  fireEvent.click(plus);
  expect(screen.queryByText("2.54631 ETH")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Review commitment" })
  ).toBeNull();
  await screen.findByText("7.63893 ETH");
  expect(screen.getByRole("status")).toHaveTextContent(
    "3 × 39 cards = 117 copies"
  );
  expect(get).toHaveBeenLastCalledWith(
    expect.objectContaining({ params: { seasons: "1", quantity: "3" } })
  );
  await review();
  expect(screen.getByText("42.36107 ETH")).toBeInTheDocument();
  expect(submit()).toBeDisabled();
  agree();
  fireEvent.click(submit());
  await screen.findByText("Test commitment saved");
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0]?.[0].body).toMatchObject({
    quote_id: multiple.quote_id,
    quantity: 3,
    seasons: 1,
  });
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("keeps quantities between 1 and 999 and lets the stepper repair invalid edits", async () => {
  render(<CommitmentTrial />);
  await screen.findByText("2.54631 ETH");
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
  await screen.findByText("2.54631 ETH");
  expect(post).not.toHaveBeenCalled();
});

it("reviews the exact UTC window and test balance before saving one trial, then requires reset consent", async () => {
  render(<CommitmentTrial />);
  await screen.findByText("2.54631 ETH");
  expect(screen.getByText("47.45369 ETH")).toBeInTheDocument();
  expect(screen.getAllByText(/2027.*15:40 UTC/u)).toHaveLength(2);
  await review();
  expect(submit()).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
  agree();
  fireEvent.click(submit());
  fireEvent.click(submit());
  await screen.findByText("Test commitment saved");
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: "subscriptions/committed/confirm",
      body: {
        quote_id: quote.quote_id,
        quantity: 1,
        seasons: 1,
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
  await screen.findByRole("button", { name: "Review commitment" });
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
    expect(
      screen.queryByRole("button", { name: "Review commitment" })
    ).toBeNull();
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
  await screen.findByText("Shortfall");
  expect(
    screen.queryByRole("button", { name: "Review commitment" })
  ).toBeNull();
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
  await screen.findByText("Test commitment saved");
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
  expect(screen.queryByText("Test commitment saved")).toBeNull();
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
  await screen.findByText("Test commitment saved");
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
  await screen.findByText("Test commitment saved");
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
  await screen.findByText("Test commitment saved");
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
      { seasons: 4 },
      { first_mint_at: "2026-01-01T00:00:00.000Z" },
      { mint_dates: [] },
      { status: "ALREADY_COMMITTED" },
    ].map((change) => ({ ...preview, quote: { ...quote, ...change } })),
  ]) {
    get.mockResolvedValueOnce(data);
    await expect(
      previewTrial(
        wallet,
        { quantity: 1, seasons: 1 },
        new AbortController().signal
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
  expect(screen.queryByText("Test commitment saved")).toBeNull();
});
