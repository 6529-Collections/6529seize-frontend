import AdvancedWaveSearchInput from "@/components/waves/drops/search/AdvancedWaveSearchInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { commonApiFetch } from "@/services/api/common-api";
import { searchIdentities } from "@/services/api/identity-search-api";
import { fetchWaveSearchAuthors } from "@/services/api/wave-search-authors-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";

jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/services/api/identity-search-api", () => ({
  searchIdentities: jest.fn(),
}));
jest.mock("@/services/api/wave-search-authors-api", () => ({
  fetchWaveSearchAuthors: jest.fn(),
}));
jest.mock("@/hooks/useDebouncedValue", () => ({
  useDebouncedValue: (value: string) => value,
}));
let mockLegacyDmsClosed = false;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => mockLegacyDmsClosed,
}));
const wave = { id: "wave-1", name: "Main Stage" } as ApiWave;
const author = {
  id: "author-1",
  chain_id: null,
  handle: "alice",
  pfp: null,
};
const props = () => ({
  query: "",
  onQueryChange: jest.fn(),
  wave,
  onWaveChange: jest.fn(),
  author: null,
  onAuthorChange: jest.fn(),
  inputRef: createRef<HTMLInputElement>(),
  enabled: true,
  readContext: "viewer",
});
function mount(
  overrides: Partial<React.ComponentProps<typeof AdvancedWaveSearchInput>> = {}
) {
  const inputProps = { ...props(), ...overrides };
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AdvancedWaveSearchInput {...inputProps} />
    </QueryClientProvider>
  );
  return inputProps;
}
beforeEach(() => {
  mockLegacyDmsClosed = false;
  jest.clearAllMocks();
  jest.mocked(fetchWaveSearchAuthors).mockResolvedValue([author]);
});

it("renders removable wave and author chips inside the search control", () => {
  const callbacks = mount({ author });
  fireEvent.click(
    screen.getByRole("button", { name: "Remove wave filter Main Stage" })
  );
  expect(callbacks.onWaveChange).toHaveBeenCalledWith(null);
  fireEvent.click(
    screen.getByRole("button", { name: "Remove author filter alice" })
  );
  expect(callbacks.onAuthorChange).toHaveBeenCalledWith(null);
});

it("leaves IME candidate selection and editing to the browser", () => {
  const callbacks = mount({ author });
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  const active = input.getAttribute("aria-activedescendant");
  for (const key of ["ArrowDown", "Enter", "Backspace", "Escape"]) {
    expect(fireEvent.keyDown(input, { key, isComposing: true })).toBe(true);
  }
  expect(input.getAttribute("aria-activedescendant")).toBe(active);
  expect(input).toHaveAttribute("aria-expanded", "true");
  expect(callbacks.onQueryChange).not.toHaveBeenCalled();
  expect(callbacks.onAuthorChange).not.toHaveBeenCalled();
  expect(callbacks.onWaveChange).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
});

it("announces no matches without an empty listbox", async () => {
  jest.mocked(fetchWaveSearchAuthors).mockResolvedValue([]);
  mount({ query: "from: missing" });
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("No matches found")
  );
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(input).not.toHaveAttribute("aria-controls");
  expect(input).not.toHaveAttribute("aria-activedescendant");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

it("chooses an author with the keyboard while preserving text", async () => {
  const callbacks = mount({ query: "hello from: ali" });
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  await screen.findByRole("option", { name: "@ alice" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(callbacks.onAuthorChange).toHaveBeenCalledWith(author);
  expect(callbacks.onQueryChange).toHaveBeenCalledWith("hello ");
  expect(fetchWaveSearchAuthors).toHaveBeenCalledWith(
    expect.objectContaining({ waveId: "wave-1", handle: "ali" })
  );
});

it("uses global profiles when the wave chip is removed", async () => {
  const chainId = `0x${"b".repeat(64)}`;
  jest
    .mocked(searchIdentities)
    .mockResolvedValue([
      { profile_id: "author-2", chain_id: chainId, handle: "bob", pfp: null },
    ] as Awaited<ReturnType<typeof searchIdentities>>);
  const callbacks = mount({ wave: null, query: "from: bob" });
  fireEvent.focus(screen.getByRole("combobox"));
  fireEvent.click(await screen.findByRole("option", { name: "@ bob" }));
  expect(searchIdentities).toHaveBeenCalledWith(
    expect.objectContaining({ search: "bob" })
  );
  expect(callbacks.onAuthorChange).toHaveBeenCalledWith({
    id: "author-2",
    chain_id: chainId,
    handle: "bob",
    pfp: null,
  });
  expect(fetchWaveSearchAuthors).not.toHaveBeenCalled();
});

it("gives a global profile without a chain id a null chain id", async () => {
  jest
    .mocked(searchIdentities)
    .mockResolvedValue([
      { profile_id: "author-2", handle: "bob", pfp: null },
    ] as Awaited<ReturnType<typeof searchIdentities>>);
  const callbacks = mount({ wave: null, query: "from: bob" });
  fireEvent.focus(screen.getByRole("combobox"));
  fireEvent.click(await screen.findByRole("option", { name: "@ bob" }));
  expect(callbacks.onAuthorChange).toHaveBeenCalledWith({
    id: "author-2",
    chain_id: null,
    handle: "bob",
    pfp: null,
  });
});

it("replaces the selected wave from autocomplete and Escape dismisses suggestions", async () => {
  const nextWave = { id: "wave-2", name: "Dev Alerts" } as ApiWave;
  jest.mocked(commonApiFetch).mockResolvedValue([nextWave]);
  const callbacks = mount({ query: "in: Dev" });
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  fireEvent.click(await screen.findByRole("option", { name: "# Dev Alerts" }));
  expect(callbacks.onWaveChange).toHaveBeenCalledWith(nextWave);
  expect(callbacks.onQueryChange).toHaveBeenCalledWith("");
  await waitFor(() => expect(input).toHaveAttribute("aria-expanded", "false"));
});

it("keeps one combobox tab stop and starts a filter from keyboard hints", () => {
  const callbacks = mount();
  const input = screen.getByRole("combobox");
  input.focus();
  fireEvent.focus(input);
  const listbox = screen.getByRole("listbox", { name: "Search filters" });
  expect(input).toHaveAttribute("aria-controls", listbox.id);
  expect(input).toHaveAttribute("aria-expanded", "true");
  const activeOptionId = input.getAttribute("aria-activedescendant");
  expect(document.getElementById(activeOptionId!)).toHaveAttribute(
    "role",
    "option"
  );
  const hints = screen.getAllByRole("option");
  expect(hints).toHaveLength(2);
  hints.forEach((hint) => expect(hint).toHaveAttribute("tabindex", "-1"));
  fireEvent.keyDown(input, { key: "Enter" });
  expect(callbacks.onQueryChange).toHaveBeenCalledWith("from: ");
});

it("Backspace on an empty query removes the author first and retains input focus", () => {
  const callbacks = mount({ author });
  const input = screen.getByRole("combobox");
  input.focus();
  fireEvent.keyDown(input, { key: "Backspace" });
  expect(callbacks.onAuthorChange).toHaveBeenCalledWith(null);
  expect(callbacks.onWaveChange).not.toHaveBeenCalled();
  expect(input).toHaveFocus();
});

it("selects a suggestion when pointer focus would otherwise blur to no target", async () => {
  const callbacks = mount({ query: "from: ali" });
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  const option = await screen.findByRole("option", { name: "@ alice" });
  // Safari can blur the input without focusing the clicked button. Model that
  // default action only when the mousedown event has not been cancelled.
  if (fireEvent.mouseDown(option)) {
    fireEvent.blur(input, { relatedTarget: null });
  }
  fireEvent.mouseUp(option);
  fireEvent.click(option);
  expect(callbacks.onAuthorChange).toHaveBeenCalledWith(author);
  expect(input).toHaveFocus();
});

it.each([
  [true, { name: "Dev", direct_message: "false", limit: "10" }],
  [false, { name: "Dev", limit: "10" }],
])(
  "offers no closed unencrypted DM as a place to search (closed: %s)",
  async (closed, params) => {
    mockLegacyDmsClosed = closed;
    jest.mocked(commonApiFetch).mockResolvedValue([]);
    mount({ query: "in: Dev" });
    fireEvent.focus(screen.getByRole("combobox"));

    await waitFor(() =>
      expect(commonApiFetch).toHaveBeenCalledWith(
        expect.objectContaining({ endpoint: "waves", params })
      )
    );
  }
);
