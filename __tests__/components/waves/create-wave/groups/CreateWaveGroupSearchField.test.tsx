import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import {
  NetworkWavePicker,
  isNetworkWaveGroup,
} from "@/components/waves/create-wave/groups/networkWaveGroups";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type DependencyList, type ReactNode } from "react";
import CreateWaveGroupSearchField from "@/components/waves/create-wave/groups/CreateWaveGroupSearchField";
import type { CreateWaveGroupSearchResultsLayout } from "@/components/waves/create-wave/groups/CreateWaveGroupSearchResults";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock("framer-motion", () => {
  const React = require("react");

  return {
    AnimatePresence: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    LazyMotion: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    domAnimation: {},
    m: {
      div: (props: any) => {
        const nextProps = { ...props };
        const { children } = nextProps;
        delete nextProps.animate;
        delete nextProps.children;
        delete nextProps.exit;
        delete nextProps.initial;
        delete nextProps.transition;

        return React.createElement("div", nextProps, children);
      },
    },
  };
});

jest.mock("react-use", () => {
  const React = require("react");
  const actual = jest.requireActual("react-use");

  return {
    ...actual,
    useDebounce: (
      callback: () => void,
      _delay: number,
      deps: DependencyList
    ) => {
      React.useEffect(callback, deps);
    },
  };
});

const emptyCriteria = { owns_nfts: [] } as unknown as ApiGroupFull["group"];
const groups: [ApiGroupFull, ApiGroupFull] = [
  {
    id: "group-1",
    group: emptyCriteria,
    name: "Alpha Group",
    created_by: { handle: "alice" },
  } as ApiGroupFull,
  {
    id: "group-2",
    group: emptyCriteria,
    name: "Beta Group",
    created_by: { handle: "builder" },
  } as ApiGroupFull,
];

const mockCommonApiFetch = commonApiFetch as jest.Mock;

function renderSearchField({
  network = false,
  defaultLabel = "Public",
  disabled = false,
  selectedGroup = null,
  allowClear = true,
  resultsLayout = "popover",
  onSelect = jest.fn(),
}: {
  readonly network?: boolean;
  readonly defaultLabel?: string;
  readonly disabled?: boolean;
  readonly selectedGroup?: ApiGroupFull | null;
  readonly allowClear?: boolean;
  readonly resultsLayout?: CreateWaveGroupSearchResultsLayout;
  readonly onSelect?: jest.Mock;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <NetworkWavePicker.Provider value={network}>
        <CreateWaveGroupSearchField
          label="Search groups..."
          defaultLabel={defaultLabel}
          disabled={disabled}
          selectedGroup={selectedGroup}
          allowClear={allowClear}
          resultsLayout={resultsLayout}
          onSelect={onSelect}
        />
      </NetworkWavePicker.Provider>
    </QueryClientProvider>
  );

  return { onSelect };
}

function renderStatefulSearchField({
  defaultLabel = "Public",
  disabled = false,
  selectedGroup = null,
  allowClear = true,
  onSelect = jest.fn(),
}: {
  readonly defaultLabel?: string;
  readonly disabled?: boolean;
  readonly selectedGroup?: ApiGroupFull | null;
  readonly allowClear?: boolean;
  readonly onSelect?: jest.Mock;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  function StatefulSearchField() {
    const [currentSelectedGroup, setCurrentSelectedGroup] =
      useState<ApiGroupDetails | null>(selectedGroup);

    return (
      <CreateWaveGroupSearchField
        label="Search groups..."
        defaultLabel={defaultLabel}
        disabled={disabled}
        selectedGroup={currentSelectedGroup}
        allowClear={allowClear}
        onSelect={(group) => {
          setCurrentSelectedGroup(group);
          onSelect(group);
        }}
      />
    );
  }

  render(
    <QueryClientProvider client={queryClient}>
      <StatefulSearchField />
    </QueryClientProvider>
  );

  return { onSelect };
}

describe("CreateWaveGroupSearchField", () => {
  it("keeps the selected group and distinguishes a failed Network search from no matches", async () => {
    const user = userEvent.setup();
    mockCommonApiFetch.mockRejectedValue(new Error("offline"));
    const { onSelect } = renderSearchField({
      network: true,
      selectedGroup: groups[0],
    });
    const search = screen.getByRole("combobox");
    await user.click(search);
    expect(
      await screen.findByText(/Couldn’t load Network groups/)
    ).toBeInTheDocument();
    expect(screen.queryByText("No groups found")).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onSelect).not.toHaveBeenCalled();
    expect(search).toHaveValue("Alpha Group");
  });

  it("announces only the eligible Network holder exclusion alongside matching groups", async () => {
    const user = userEvent.setup();
    const eligible = {
      ...groups[0],
      visible: true,
      is_private: false,
      stays_on_site: false,
      chain_id: chainGroupIdOf("group-1"),
    };
    const holder = {
      ...eligible,
      id: "holder",
      chain_id: chainGroupIdOf("holder"),
      group: { owns_nfts: [{ name: "MEMES", tokens: ["7"] }] },
    };
    mockCommonApiFetch.mockResolvedValue([
      {
        ...holder,
        stays_on_site: true,
        group: { owns_nfts: [{ name: "OTHER", tokens: ["7"] }] },
      },
      holder,
      eligible,
    ]);
    const { onSelect } = renderSearchField({ network: true });
    await user.type(screen.getByRole("combobox"), "Alpha");
    expect(
      await screen.findByText(/can’t verify current holders/)
    ).toBeVisible();
    expect(screen.queryByText(/This collection can’t be used/)).toBeNull();
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith(eligible);
  });

  it.each(["MEMES", "GRADIENTS", "MEMELAB", "NEXTGEN", "OTHER"])(
    "explains why a %s holder group and a manual inclusion cannot be used for Network creation",
    async (name) => {
      const holder = {
        ...groups[0],
        visible: true,
        is_private: false,
        stays_on_site: false,
        chain_id: chainGroupIdOf("group-1"),
        group: {
          owns_nfts: [{ name, tokens: ["7"], match_mode: "ALL_TOKENS" }],
          identity_group_identities_count: 1,
        },
      };
      const user = userEvent.setup();
      mockCommonApiFetch.mockResolvedValue([holder]);
      const { onSelect } = renderSearchField({ network: true });
      await user.type(screen.getByRole("combobox"), "Alpha");
      expect(
        await screen.findByText(
          name === "OTHER"
            ? /This collection can’t be used/
            : /can’t verify current holders/
        )
      ).toBeVisible();
      expect(screen.getByRole("option")).toHaveAttribute(
        "aria-disabled",
        "true"
      );
      expect(screen.queryByRole("option", { name: /Alpha Group/ })).toBeNull();
      await user.keyboard("{ArrowDown}{Enter}");
      expect(onSelect).not.toHaveBeenCalled();
    }
  );

  it("matches imported groups by derived id and permits old native mirror flags only for exact public groups", () => {
    const imported = {
      ...groups[0],
      chain_id: chainGroupIdOf("group-1"),
      visible: true,
      is_private: false,
      stays_on_site: false,
    };
    expect(isNetworkWaveGroup(imported)).toBe(true);
    expect(isNetworkWaveGroup({ ...imported, stays_on_site: true })).toBe(
      false
    );
    const native = { ...imported, id: imported.chain_id, stays_on_site: true };
    expect(isNetworkWaveGroup(native)).toBe(true);
    expect(isNetworkWaveGroup({ ...native, is_private: true })).toBe(false);
    expect(isNetworkWaveGroup({ ...native, visible: false })).toBe(false);
    expect(isNetworkWaveGroup({ ...native, is_direct_message: true })).toBe(
      false
    );
    expect(isNetworkWaveGroup({ ...imported, chain_id: null })).toBe(false);
    expect(
      isNetworkWaveGroup({
        ...native,
        id: "0x" + "00".repeat(32),
        chain_id: "0x" + "00".repeat(32),
      })
    ).toBe(false);
  });
  it("keeps hidden, private, direct, unknown and site-only groups out of Network keyboard selection", async () => {
    const user = userEvent.setup();
    const allowed = {
      ...groups[1],
      id: "0x" + "5a".repeat(32),
      chain_id: "0x" + "5a".repeat(32),
      visible: true,
      is_private: false,
      stays_on_site: false,
    };
    const blocked = [
      { visible: false },
      { is_private: true },
      { is_direct_message: true },
      { stays_on_site: true },
      { stays_on_site: undefined },
    ].map((flags, index) => ({
      ...allowed,
      id: "blocked-" + index,
      name: "Blocked",
      ...flags,
    }));
    mockCommonApiFetch.mockResolvedValueOnce([...blocked, ...blocked, allowed]);
    const { onSelect } = renderSearchField({ network: true });
    await user.click(screen.getByRole("combobox"));
    expect(await screen.findByRole("option")).toHaveTextContent("Beta Group");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith(allowed);
  });
  beforeEach(() => {
    mockCommonApiFetch.mockResolvedValue(groups);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("uses the modal search sizing and vertically centered search icon", () => {
    renderSearchField();

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    const searchIcon = input.parentElement?.querySelector("svg");
    const label = screen.getByText("Search groups...", { selector: "label" });

    expect(input).toHaveClass("tw-text-base", "sm:tw-text-sm");
    expect(label).toHaveClass("tw-text-base", "sm:tw-text-sm");
    expect(searchIcon).toHaveClass(
      "tw-top-1/2",
      "-tw-translate-y-1/2",
      "tw-size-5"
    );
  });

  it("reserves inline space for the group label, search icon and clear action", () => {
    renderSearchField({ selectedGroup: groups[0] });
    const input = screen.getByRole("combobox", { name: "Search groups..." });
    const label = screen.getByText("Search groups...", { selector: "label" });
    const clear = screen.getByRole("button", { name: "Clear selected group" });

    expect(input).toHaveClass("tw-ps-10", "tw-pe-10");
    expect(input.parentElement?.querySelector("svg")).toHaveClass("tw-start-3");
    expect(clear).toHaveClass("tw-end-2.5");
    expect(label).toHaveClass("tw-start-1", "tw-ms-7", "rtl:tw-origin-right");
    expect(label).not.toHaveClass("rtl:peer-focus:tw-translate-x-1/4");
  });

  it("opens on focus, renders results, and selects with keyboard", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderSearchField();

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);

    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(
      await screen.findByRole("option", { name: /Alpha Group/i })
    ).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");

    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(groups[0]));
    expect(input).toHaveValue("Alpha Group");
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("renders inline results without absolute popover wrappers and keeps keyboard selection", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderSearchField({ resultsLayout: "inline" });

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);

    const listbox = await screen.findByRole("listbox");
    const panel = listbox.parentElement?.parentElement;
    const wrapper = panel?.parentElement;

    expect(wrapper).toHaveClass("tw-mt-1.5");
    expect(wrapper).not.toHaveClass("tw-absolute");
    expect(panel).not.toHaveClass("tw-absolute");

    await user.keyboard("{ArrowDown}{Enter}");

    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(groups[0]));
  });

  it("uses the debounced search value for group queries", async () => {
    const user = userEvent.setup();
    mockCommonApiFetch.mockImplementation(async ({ params }: any) =>
      params.group_name === "missing" ? [] : groups
    );
    renderSearchField();

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);
    await screen.findByRole("option", { name: /Alpha Group/i });

    await user.clear(input);
    await user.type(input, "missing");

    await waitFor(() =>
      expect(mockCommonApiFetch).toHaveBeenCalledWith({
        endpoint: "groups",
        params: { group_name: "missing" },
      })
    );
    expect(await screen.findByText("No groups found")).toBeInTheDocument();
  });

  it("highlights literal search matches case-insensitively", async () => {
    const user = userEvent.setup();
    mockCommonApiFetch.mockResolvedValue([
      {
        id: "group-literal",
        name: "A.a A.A Group",
        created_by: { handle: "literal-owner" },
      } as ApiGroupFull,
    ]);
    renderSearchField();

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);
    await user.type(input, "a.a");

    const option = await screen.findByRole("option", {
      name: /A\.a A\.A Group/i,
    });

    await waitFor(() => {
      const highlightedParts = Array.from(
        option.querySelectorAll(".tw-text-primary-300")
      ).map((element) => element.textContent);

      expect(highlightedParts).toEqual(["A.a", "A.A"]);
    });
  });

  it("renders the selected group as the initial input value", () => {
    renderSearchField({ selectedGroup: groups[0] });

    expect(
      screen.getByRole("combobox", { name: "Search groups..." })
    ).toHaveValue("Alpha Group");
    expect(screen.getByText("Current group: Alpha Group")).toBeInTheDocument();
  });

  it("syncs input and search query when selected group changes externally", async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
    const renderField = (selectedGroup: ApiGroupFull | null) => (
      <QueryClientProvider client={queryClient}>
        <CreateWaveGroupSearchField
          label="Search groups..."
          defaultLabel="Public"
          disabled={false}
          selectedGroup={selectedGroup}
          onSelect={onSelect}
        />
      </QueryClientProvider>
    );

    const { rerender } = render(renderField(groups[0]));
    const input = screen.getByRole("combobox", { name: "Search groups..." });

    expect(input).toHaveValue("Alpha Group");

    rerender(renderField(groups[1]));

    expect(input).toHaveValue("Beta Group");
    expect(screen.getByText("Current group: Beta Group")).toBeInTheDocument();

    await user.click(input);

    await waitFor(() =>
      expect(mockCommonApiFetch).toHaveBeenCalledWith({
        endpoint: "groups",
        params: { group_name: "Beta Group" },
      })
    );

    rerender(renderField(null));

    await waitFor(() => expect(input).toHaveValue(""));
    expect(screen.getByText("Public")).toBeInTheDocument();
    expect(screen.queryByText(/Current group:/)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(mockCommonApiFetch).toHaveBeenCalledWith({
        endpoint: "groups",
        params: {},
      })
    );
  });

  it("keeps the current group while preserving typed search text", async () => {
    const { onSelect } = renderStatefulSearchField({
      selectedGroup: groups[0],
    });

    const input = screen.getByRole("combobox", { name: "Search groups..." });

    fireEvent.change(input, { target: { value: "Custom query" } });

    expect(onSelect).not.toHaveBeenCalledWith(null);
    await waitFor(() => expect(input).toHaveValue("Custom query"));
    expect(screen.getByText("Current group: Alpha Group")).toBeInTheDocument();
  });

  it("restores selected group text when Escape dismisses an unselected query", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderStatefulSearchField({
      selectedGroup: groups[0],
    });

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);
    await user.clear(input);
    await user.type(input, "Custom query");

    expect(input).toHaveValue("Custom query");

    await user.keyboard("{Escape}");

    await waitFor(() => expect(input).toHaveValue("Alpha Group"));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("restores selected group text when outside click dismisses an unselected query", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderStatefulSearchField({
      selectedGroup: groups[0],
    });

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);
    await user.clear(input);
    await user.type(input, "Custom query");

    expect(input).toHaveValue("Custom query");

    await user.click(document.body);

    await waitFor(() => expect(input).toHaveValue("Alpha Group"));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("closes the results on Escape and outside click", async () => {
    const user = userEvent.setup();
    renderSearchField();

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);
    await user.type(input, "a");
    expect(await screen.findByRole("listbox")).toBeInTheDocument();

    const stopPropagationSpy = jest.spyOn(Event.prototype, "stopPropagation");
    try {
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
      expect(stopPropagationSpy).toHaveBeenCalled();
    } finally {
      stopPropagationSpy.mockRestore();
    }

    await user.click(input);
    await user.type(input, "a");
    expect(await screen.findByRole("listbox")).toBeInTheDocument();

    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  });

  it("only clears the selected group when clearing is allowed", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderSearchField({ selectedGroup: groups[0] });

    await user.click(
      screen.getByRole("button", { name: "Clear selected group" })
    );

    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("hides clear action when clearing is disabled", () => {
    renderSearchField({ selectedGroup: groups[0], allowClear: false });

    expect(
      screen.queryByRole("button", { name: "Clear selected group" })
    ).not.toBeInTheDocument();
  });

  it("does not open or query while disabled", async () => {
    const user = userEvent.setup();
    renderSearchField({ disabled: true });

    const input = screen.getByRole("combobox", { name: "Search groups..." });
    await user.click(input);

    expect(input).toBeDisabled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(mockCommonApiFetch).not.toHaveBeenCalled();
  });
});
