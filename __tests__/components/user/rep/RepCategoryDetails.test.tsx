import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { refreshProfileRatingLists } from "@/components/react-query-wrapper/utils/refreshProfileRatingLists";
import RepCategoryDetails from "@/components/user/rep/RepCategoryDetails";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiRepCategory } from "@/generated/models/ApiRepCategory";
import { useRepAllocation } from "@/hooks/useRepAllocation";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext, type ReactNode } from "react";

jest.mock("@/hooks/useRepAllocation");
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiPost: jest.fn(),
}));
const allocation = jest.mocked(useRepAllocation);
const fetchApi = jest.mocked(commonApiFetch);
const post = jest.mocked(commonApiPost);
const owner = {
  id: "owner-id",
  query: "owner",
  handle: "owner",
  pfp: null,
  wallets: [],
} as unknown as ApiIdentity;
const target = { ...owner, id: "target-id", query: "target", handle: "target" };
const category: ApiRepCategory = {
  category: "Artist",
  total_rep: 50,
  contributor_count: 2,
  authenticated_user_contribution: null,
  top_contributors: [],
};
const requestAuth = jest.fn();
const onProfileRepModify = jest.fn();
const onSuccess = jest.fn();
let rows: {
  profile: { id: string; handle: string; primary_address: string; pfp: null };
  contribution: number;
}[];
let ownContribution: number;

// The finality notice has its own live region beside the contributor total.
function getContributionChange() {
  const changes = screen
    .getAllByRole("status")
    .filter((node) => node instanceof HTMLOutputElement);
  expect(changes).toHaveLength(1);
  const [change] = changes;
  if (!change) throw new Error("Missing contribution change");
  expect(change).toHaveTextContent("→");
  return change;
}

function setup(
  profile: ApiIdentity,
  direction: "received" | "given",
  viewer: ApiIdentity | null = owner,
  autoFocusOwnAmount = false
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  onProfileRepModify.mockImplementation((scope) =>
    refreshProfileRatingLists(client, "REP", scope)
  );
  function Wrapper({ children }: { readonly children: ReactNode }) {
    const auth = useContext(AuthContext);
    const queries = useContext(ReactQueryWrapperContext);
    return (
      <QueryClientProvider client={client}>
        <AuthContext
          value={{
            ...auth,
            connectedProfile: viewer,
            activeProfileProxy: null,
            requestAuth,
            setToast: jest.fn(),
          }}
        >
          <ReactQueryWrapperContext value={{ ...queries, onProfileRepModify }}>
            {children}
          </ReactQueryWrapperContext>
        </AuthContext>
      </QueryClientProvider>
    );
  }
  return render(
    <RepCategoryDetails
      profile={profile}
      category={category}
      direction={direction}
      autoFocusOwnAmount={autoFocusOwnAmount}
      onOpenGlobalCategory={jest.fn()}
      onBusyChange={jest.fn()}
      onSuccess={onSuccess}
    />,
    { wrapper: Wrapper }
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  ownContribution = 20;
  rows = [
    {
      profile: {
        id: "alice-id",
        handle: "alice",
        primary_address: "0x1",
        pfp: null,
      },
      contribution: 30,
    },
    {
      profile: {
        id: "bob-id",
        handle: "bob",
        primary_address: "0x2",
        pfp: null,
      },
      contribution: 20,
    },
  ];
  requestAuth.mockResolvedValue({ success: true });
  allocation.mockImplementation(() => ({
    ratingStats: [],
    repState: {
      category: "Artist",
      rater_contribution: ownContribution,
      rating: 50,
      contributor_count: 2,
    },
    heroAvailableRep: 80,
    proxyAvailableCredit: null,
    minMaxValues: { min: -80, max: 80 },
    isError: false,
    isFetching: false,
    retry: jest.fn(),
  }));
  fetchApi.mockImplementation(async ({ endpoint }) => {
    if (endpoint.startsWith("identities/")) {
      const handle = endpoint.slice("identities/".length);
      return { ...target, id: `${handle}-id`, handle, query: handle };
    }
    return { data: rows.map((row) => ({ ...row })), page: 1, next: false };
  });
  post.mockImplementation(async ({ endpoint, body }) => {
    const handle = endpoint.split("/")[1];
    const change = body as { amount: number };
    rows = rows.map((row) =>
      row.profile.handle === handle
        ? { ...row, contribution: change.amount }
        : row
    );
    return undefined;
  });
});

it("rereads contributors on reopen so a new block can remove a cached rating", async () => {
  const view = setup(target, "received", null);
  await screen.findByRole("link", { name: "alice" });
  expect(fetchApi).toHaveBeenCalledTimes(1);
  const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  try {
    view.rerender(<></>);
    rows = rows.filter((row) => row.profile.handle !== "alice");
    view.rerender(
      <RepCategoryDetails
        profile={target}
        category={category}
        direction="received"
        onOpenGlobalCategory={jest.fn()}
        onBusyChange={jest.fn()}
      />
    );
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "alice" })).toBeNull()
    );
    expect(screen.getByRole("link", { name: "bob" })).toBeInTheDocument();
    expect(fetchApi).toHaveBeenCalledTimes(2);
  } finally {
    clock.mockRestore();
  }
});

it("pins only your editable contribution, accepts negative values, and saves the desired total", async () => {
  const user = userEvent.setup();
  setup(target, "received");
  const amount = await screen.findByRole("textbox", {
    name: "Your REP in Artist",
  });
  await waitFor(() => expect(amount).toHaveValue("20"));
  expect(amount).toHaveAttribute("inputmode", "text");
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  expect(screen.getByRole("link", { name: "You" })).toHaveAttribute(
    "href",
    "/owner"
  );
  const readsBeforeTyping = fetchApi.mock.calls.length;
  await user.clear(amount);
  await user.type(amount, "-15");
  expect(fetchApi).toHaveBeenCalledTimes(readsBeforeTyping);
  expect(post).not.toHaveBeenCalled();
  expect(amount).toHaveClass("tw-text-iron-100");
  expect(getContributionChange()).toHaveTextContent("20 → -15");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith({
      endpoint: "profiles/target/rep/rating",
      body: { amount: -15, category: "Artist" },
    })
  );
  expect(onProfileRepModify).toHaveBeenCalledWith(
    expect.objectContaining({ targetProfiles: [target] })
  );
  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1), {
    timeout: 2000,
  });
});

it("makes the owner's received categories read-only", async () => {
  setup(owner, "received");
  await screen.findByRole("link", { name: "alice" });
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "You" })).not.toBeInTheDocument();
});

it.each([
  { current: 20, value: "10", display: "10", color: "tw-text-emerald-400" },
  { current: -20, value: "-10", display: "-10", color: "tw-text-rose-400" },
  { current: 20, value: "0", display: "0", color: "tw-text-iron-100" },
  { current: 20, value: "-", display: "—", color: "tw-text-iron-100" },
])(
  "colors a Received total by its sign (%j)",
  async ({ current, value, display, color }) => {
    const user = userEvent.setup();
    ownContribution = current;
    setup(target, "received");
    await screen.findByRole("link", { name: "alice" });
    const input = screen.getByRole("textbox", { name: "Your REP in Artist" });
    const reads = fetchApi.mock.calls.length;
    await user.clear(input);
    await user.type(input, value);
    expect(
      within(getContributionChange()).getByText(display, { exact: true })
    ).toHaveClass(color);
    expect(input).toHaveClass("tw-text-iron-100");
    expect(fetchApi).toHaveBeenCalledTimes(reads);
    expect(post).not.toHaveBeenCalled();
  }
);

it.each([
  {
    value: "10",
    total: "30",
    inputColor: "tw-text-emerald-400",
    totalColor: "tw-text-emerald-400",
    delta: "−20",
  },
  {
    value: "-10",
    total: "10",
    inputColor: "tw-text-rose-400",
    totalColor: "tw-text-emerald-400",
    delta: "−40",
  },
  {
    value: "-20",
    total: "0",
    inputColor: "tw-text-rose-400",
    totalColor: "tw-text-iron-100",
    delta: "−50",
  },
  {
    value: "-60",
    total: "-40",
    inputColor: "tw-text-rose-400",
    totalColor: "tw-text-rose-400",
    delta: "−90",
  },
])(
  "keeps Given totals distinct from their signed adjustments (%j)",
  async ({ value, total, inputColor, totalColor, delta }) => {
    const user = userEvent.setup();
    setup(owner, "given");
    const input = await screen.findByRole("textbox", { name: "alice" });
    const reads = fetchApi.mock.calls.length;
    await user.clear(input);
    await user.type(input, value);
    expect(input).toHaveClass(inputColor);
    expect(
      within(getContributionChange()).getByText(total, { exact: true })
    ).toHaveClass(totalColor);
    expect(screen.getByTitle(delta)).toHaveClass("tw-text-rose-400");
    expect(fetchApi).toHaveBeenCalledTimes(reads);
    expect(post).not.toHaveBeenCalled();
  }
);

it("pins an empty You input for a first contribution and grants only on submit", async () => {
  const user = userEvent.setup();
  ownContribution = 0;
  rows = [
    {
      profile: {
        id: "dana-id",
        handle: "repqa-dana",
        primary_address: "0x4",
        pfp: null,
      },
      contribution: 5000,
    },
  ];
  setup(target, "received", owner, true);
  await screen.findByRole("link", { name: "repqa-dana" });
  expect(screen.getAllByRole("link")[0]).toHaveTextContent("You");
  const input = screen.getByRole("textbox", { name: "Your REP in Artist" });
  expect(input).toHaveValue("");
  expect(input).toHaveAttribute("placeholder", "0");
  expect(input).toHaveAttribute("aria-invalid", "false");
  expect(input).toHaveFocus();
  await user.type(input, "81");
  expect(screen.getByRole("button", { name: "Grant Rep" })).toBeDisabled();
  expect(screen.getByText("Available REP", { exact: true })).toHaveClass(
    "tw-text-rose-400"
  );
  await user.keyboard("{Escape}");
  await user.type(input, "15");
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Grant Rep" })).toBeEnabled();
  await user.keyboard("{Escape}");
  expect(input).toHaveValue("");
  expect(
    screen.queryByRole("button", { name: "Grant Rep" })
  ).not.toBeInTheDocument();
  await user.type(input, "15{Enter}");
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith({
      endpoint: "profiles/target/rep/rating",
      body: { amount: 15, category: "Artist" },
    })
  );
});

it("keeps an existing negative contribution first and editable", async () => {
  ownContribution = -20;
  setup(target, "received");
  const input = await screen.findByRole("textbox", {
    name: "Your REP in Artist",
  });
  expect(input).toHaveValue("-20");
  expect(screen.getAllByRole("link")[0]).toHaveTextContent("You");
});

it("focuses the existing desktop amount without selecting its digits", async () => {
  ownContribution = 12345;
  const user = userEvent.setup();
  setup(target, "received", owner, true);
  const input = await screen.findByRole("textbox", {
    name: "Your REP in Artist",
  });
  await waitFor(() => {
    expect(input).toHaveFocus();
    expect(input).toHaveValue("12345");
    expect((input as HTMLInputElement).selectionStart).toBe(5);
    expect((input as HTMLInputElement).selectionEnd).toBe(5);
  });
  await user.keyboard("7");
  expect(input).toHaveValue("123457");
  await user.keyboard("8");
  expect(input).toHaveValue("1234578");
});

it("does not autofocus the mobile amount", async () => {
  ownContribution = 12345;
  setup(target, "received");
  const input = await screen.findByRole("textbox", {
    name: "Your REP in Artist",
  });
  expect(input).toHaveValue("12,345");
  expect(input).not.toHaveFocus();
});

it("keeps the You input empty after removing a contribution", async () => {
  const user = userEvent.setup();
  post.mockImplementation(async () => {
    ownContribution = 0;
  });
  const { container } = setup(target, "received");
  const announcement = container.querySelector(
    '[aria-live="polite"][aria-atomic="true"]'
  );
  expect(announcement).toBeInTheDocument();
  expect(announcement).toBeEmptyDOMElement();
  const input = await screen.findByRole("textbox", {
    name: "Your REP in Artist",
  });
  await user.clear(input);
  await user.type(input, "0");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(input).toHaveValue(""));
  expect(screen.getByRole("link", { name: "You" })).toBeInTheDocument();
  expect(screen.getByText("Saved")).toBeInTheDocument();
  expect(announcement).toHaveTextContent("Saved");
  expect(screen.getAllByRole("link")).toHaveLength(3);
  expect(post).toHaveBeenCalledWith({
    endpoint: "profiles/target/rep/rating",
    body: { amount: 0, category: "Artist" },
  });
});

it("validates the combined credit budget and releases credit before spending", async () => {
  const user = userEvent.setup();
  setup(owner, "given");
  const alice = await screen.findByRole("textbox", { name: "alice" });
  const bob = screen.getByRole("textbox", { name: "bob" });
  await user.clear(alice);
  await user.type(alice, "100");
  await user.clear(bob);
  await user.type(bob, "40");
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("credit limit");
  expect(alice).toHaveAccessibleDescription(/credit limit/);
  expect(alice).toHaveAttribute("aria-invalid", "true");
  await user.clear(alice);
  await user.type(alice, "0");
  await user.clear(bob);
  await user.type(bob, "110");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
  expect(post.mock.calls.map(([request]) => request)).toEqual([
    {
      endpoint: "profiles/alice/rep/rating",
      body: { amount: 0, category: "Artist" },
    },
    {
      endpoint: "profiles/bob/rep/rating",
      body: { amount: 110, category: "Artist" },
    },
  ]);
});

it("retains failed edits and does not repeat successful writes after a partial save", async () => {
  const user = userEvent.setup();
  const successfulWrite = post.getMockImplementation();
  let failBob = true;
  post.mockImplementation(async (request) => {
    if (request.endpoint.includes("/bob/") && failBob)
      throw new Error("Unavailable");
    return successfulWrite?.(request);
  });
  setup(owner, "given");
  const alice = await screen.findByRole("textbox", { name: "alice" });
  const bob = screen.getByRole("textbox", { name: "bob" });
  await user.clear(alice);
  await user.type(alice, "0");
  await user.clear(bob);
  await user.type(bob, "100");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("alert");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  );
  expect(bob).toHaveValue("100");
  expect(onSuccess).not.toHaveBeenCalled();
  expect(onProfileRepModify).toHaveBeenCalledTimes(1);
  expect(onProfileRepModify).toHaveBeenCalledWith(
    expect.objectContaining({
      targetProfiles: [expect.objectContaining({ handle: "alice" })],
    })
  );
  await user.clear(bob);
  await user.type(bob, "100");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  failBob = false;
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(post.mock.calls.map(([request]) => request.endpoint)).toEqual([
    "profiles/alice/rep/rating",
    "profiles/bob/rep/rating",
    "profiles/bob/rep/rating",
  ]);
});

it.each([
  { direction: "received" as const, viewer: null },
  { direction: "given" as const, viewer: owner },
])(
  "keeps unauthorized $direction lists read-only",
  async ({ direction, viewer }) => {
    setup(target, direction, viewer);
    await screen.findByRole("link", { name: "alice" });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "You" })).not.toBeInTheDocument();
  }
);

it("explains an invalid amount on the field", async () => {
  const user = userEvent.setup();
  setup(target, "received");
  const amount = await screen.findByRole("textbox", {
    name: "Your REP in Artist",
  });
  await user.clear(amount);
  await user.type(amount, "-");
  expect(amount).toHaveAttribute("aria-invalid", "true");
  expect(amount).toHaveAccessibleDescription(/Enter a whole number/);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
});

it("blocks a batch whose first write cannot clear a negative remaining allowance", async () => {
  const user = userEvent.setup();
  allocation.mockReturnValue({
    ratingStats: [],
    repState: {
      category: "Artist",
      rater_contribution: 30,
      rating: 50,
      contributor_count: 2,
    },
    heroAvailableRep: -40,
    proxyAvailableCredit: null,
    minMaxValues: { min: 10, max: -10 },
    isError: false,
    isFetching: false,
    retry: jest.fn(),
  });
  setup(owner, "given");
  const alice = await screen.findByRole("textbox", { name: "alice" });
  const bob = screen.getByRole("textbox", { name: "bob" });
  await user.clear(alice);
  await user.type(alice, "0");
  await user.clear(bob);
  await user.type(bob, "0");
  // Releasing 50 in total is enough, but the first release of 30 still leaves debt.
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
});
