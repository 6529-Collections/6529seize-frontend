import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EmmaListSearch from "@/components/utils/input/emma/EmmaListSearch";
import RepCategorySearch from "@/components/utils/input/rep-category/RepCategorySearch";
import { getMessageLocale, loadLocaleMessages, t } from "@/i18n/messages";
import { MESSAGE_LOCALES } from "@/i18n/locales";

// The shared mock does not schedule debounce callbacks.
jest.unmock("react-use");

const mockQuery = jest.fn();
jest.mock("@tanstack/react-query", () => ({ useQuery: () => mockQuery() }));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  QueryKey: {
    EMMA_IDENTITY_ALLOWLISTS: "allowlists",
    REP_CATEGORIES_SEARCH: "categories",
  },
}));
jest.mock("@/components/auth/Auth", () => {
  const { createContext } = jest.requireActual<typeof import("react")>("react");
  return {
    AuthContext: createContext({ connectedProfile: { handle: "viewer" } }),
  };
});
jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/services/distribution-plan-api", () => ({
  distributionPlanApiFetch: jest.fn(),
}));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  mockQuery.mockReset();
});

const lists = [
  { id: "a", name: "Alpha", description: "First" },
  { id: "b", name: "Beta", description: "Second" },
];

it.each(["inline", "popover"] as const)(
  "returns focus on EMMA selection and closes on Tab out of %s results",
  async (resultsLayout) => {
    mockQuery.mockReturnValue({ data: lists, isFetching: false });
    const user = userEvent.setup();
    const onSelect = jest.fn();
    render(
      <>
        <EmmaListSearch
          label="Search allowlists"
          loadingLabel="Loading"
          noResultsLabel="No results"
          selectedId="b"
          resultsLayout={resultsLayout}
          onSelect={onSelect}
        />
        <button type="button">Next</button>
      </>
    );

    const input = screen.getByRole("textbox", { name: "Search allowlists" });
    await user.tab();
    expect(input).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    const selected = screen.getByRole("button", { current: true });
    expect(selected).toHaveFocus();
    expect(selected).toHaveAccessibleName("Beta Second");
    await user.tab();
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
    expect(input).not.toHaveAttribute("aria-controls");

    await user.tab({ shift: true });
    expect(input).toHaveFocus();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(lists[0]);
    expect(input).toHaveFocus();
    expect(input).toHaveValue("Alpha");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  }
);

function CategoryField() {
  const [category, setCategory] = useState<string | null>("Art");
  return <RepCategorySearch category={category} setCategory={setCategory} />;
}

it("keeps the first Escape in the picker and restores focus on selection and clear", async () => {
  mockQuery.mockReturnValue({ data: ["Art", "Artist"] });
  const user = userEvent.setup();
  const onKeyDown = jest.fn();
  render(
    <form onKeyDown={onKeyDown}>
      <CategoryField />
    </form>
  );

  const input = screen.getByRole("textbox", { name: "Rep Category" });
  await user.tab();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("button", { current: true })).toHaveFocus();
  onKeyDown.mockClear();
  await user.keyboard("{Escape}");
  expect(onKeyDown).not.toHaveBeenCalled();
  expect(input).toHaveFocus();
  expect(input).not.toHaveAttribute("aria-controls");
  await user.keyboard("{Escape}");
  expect(onKeyDown).toHaveBeenCalledTimes(1);

  await user.click(input);
  await user.keyboard("{ArrowUp} ");
  expect(input).toHaveValue("Artist");
  expect(input).toHaveFocus();
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  await user.tab();
  expect(screen.getByRole("button", { name: "Clear category" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(input).toHaveValue("");
  expect(input).toHaveFocus();
  expect(input).not.toHaveAttribute("aria-controls");
});

it("announces draft state and hides outdated results during debounce", async () => {
  jest.useFakeTimers();
  mockQuery.mockReturnValue({ data: ["Art"] });
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const field = () => (
    <RepCategorySearch
      category="Art"
      setCategory={jest.fn()}
      disableInputCategoryAsValue
    />
  );
  const { rerender } = render(field());
  const input = screen.getByRole("textbox");
  const initialId = input.id;
  await user.click(input);
  expect(screen.getByRole("button", { name: "Art" })).toBeInTheDocument();

  fireEvent.change(input, { target: { value: "ab" } });
  expect(input.id).toBe(initialId);
  expect(input).toHaveAccessibleDescription(
    "Type at least 3 characters to search."
  );
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  mockQuery.mockReturnValue({ data: [] });
  fireEvent.change(input, { target: { value: "abc" } });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Searching REP categories"
  );
  act(() => {
    jest.advanceTimersByTime(199);
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Searching REP categories"
  );
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(screen.getByRole("status")).toHaveTextContent(/^No results$/);
  mockQuery.mockReturnValue({ isError: true });
  rerender(field());
  expect(screen.getByRole("status")).toHaveTextContent(
    "Could not search REP categories."
  );
  expect(input).toHaveFocus();
});

it.each(MESSAGE_LOCALES)(
  "associates localized validation and search hints in %s",
  async (locale) => {
    await loadLocaleMessages(locale);
    jest.spyOn(navigator, "languages", "get").mockReturnValue([locale]);
    mockQuery.mockReturnValue({ data: [] });
    const user = userEvent.setup();
    const setCategory = jest.fn();
    const { rerender } = render(
      <RepCategorySearch category={null} setCategory={setCategory} error />
    );
    const input = screen.getByRole("textbox", {
      name: t(locale, "network.groupInspection.repCategory"),
    });
    const errorKey = "network.groupInspection.repCategoryRequired";
    expect(input).toHaveAccessibleDescription(t(locale, errorKey));
    expect(screen.getByRole("alert")).toHaveAttribute(
      "lang",
      getMessageLocale(locale, errorKey)
    );
    rerender(
      <RepCategorySearch
        category={null}
        setCategory={setCategory}
        error
        hideDefaultError
      />
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await user.tab();
    const hintKey = "rep.categories.search.minChars";
    expect(input).toHaveAccessibleDescription(t(locale, hintKey));
    expect(screen.getByRole("status")).toHaveAttribute(
      "lang",
      getMessageLocale(locale, hintKey)
    );
  }
);
