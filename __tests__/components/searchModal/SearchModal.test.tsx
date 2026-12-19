import { t } from "@/i18n/messages";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

jest.mock("@/helpers/Helpers", () => ({
  formatAddress: (address: string) =>
    `${address.slice(0, 6)}...${address.slice(-4)}`,
}));

jest.mock("@fortawesome/free-solid-svg-icons", () => ({
  faSearch: "fa-search",
  faTimesCircle: "fa-times-circle",
}));

import {
  SearchWalletsDisplay,
  SearchModalDisplay,
} from "@/components/searchModal/SearchModal";

describe("SearchWalletsDisplay", () => {
  it("removes the named search filter without translating its value", () => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["es-ES"]);
    try {
      const identity = "Name-{token}";
      const setSearchWallets = jest.fn();
      render(
        <SearchWalletsDisplay
          searchWallets={[identity, "other.eth"]}
          setSearchWallets={setSearchWallets}
          setShowSearchModal={jest.fn()}
        />
      );
      const remove = t("es-ES", "identityFilter.removeFromSearch", {
        identity,
      });
      expect(remove).toContain(identity);
      expect(remove).not.toBe(`Remove ${identity} from search`);
      fireEvent.click(screen.getByRole("button", { name: remove }));
      expect(setSearchWallets).toHaveBeenCalledWith(["other.eth"]);
      expect(
        screen.getByRole("button", {
          name: t("es-ES", "identityFilter.clearSearch"),
        })
      ).toBeInTheDocument();
    } finally {
      languages.mockRestore();
    }
  });

  it("formats addresses", () => {
    function Wrapper() {
      const [wallets, setWallets] = React.useState([
        "0x1234567890abcdef1234567890abcdef12345678",
        "bob.eth",
      ]);
      return (
        <SearchWalletsDisplay
          searchWallets={wallets}
          setSearchWallets={setWallets}
          setShowSearchModal={jest.fn()}
        />
      );
    }
    render(<Wrapper />);
    expect(screen.getByText("0x1234...5678")).toBeInTheDocument();
    expect(screen.getByText("bob.eth")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /^Remove 0x[a-f0-9]+ from search$/i })
    );
    expect(screen.queryByText("0x1234...5678")).not.toBeInTheDocument();
  });
});

describe("SearchModalDisplay", () => {
  function Wrapper({ initial }: { initial: string[] }) {
    const [wallets, setWallets] = React.useState(initial);
    return (
      <SearchModalDisplay
        show={true}
        setShow={jest.fn()}
        searchWallets={wallets}
        setSearchWallets={setWallets}
      />
    );
  }

  it("adds new wallet from input", () => {
    render(<Wrapper initial={[]} />);
    const input = screen.getByPlaceholderText("Handle, ENS, or wallet address");
    fireEvent.change(input, { target: { value: "0xabc" } });
    fireEvent.click(screen.getByLabelText("Add identity filter"));
    expect(screen.getByText("0xabc")).toBeInTheDocument();
  });

  it("prevents duplicate wallets and keeps the error announced after the shake", async () => {
    render(<Wrapper initial={["dup"]} />);
    const input = screen.getByPlaceholderText("Handle, ENS, or wallet address");
    fireEvent.change(input, { target: { value: "dup" } });
    fireEvent.click(screen.getByLabelText("Add identity filter"));
    expect(screen.getAllByText("dup").length).toBe(1);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(
      "That identity is already included."
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "That identity is already included."
    );
    await waitFor(() => expect(input).not.toHaveAttribute("aria-invalid"));
    expect(input).toHaveAccessibleDescription(
      "That identity is already included."
    );

    fireEvent.change(input, { target: { value: "new.eth" } });
    expect(input).not.toHaveAccessibleDescription();
  });

  it("prevents duplicates that differ only by casing", () => {
    render(<Wrapper initial={["Alice"]} />);
    const input = screen.getByPlaceholderText("Handle, ENS, or wallet address");
    fireEvent.change(input, { target: { value: "alice" } });
    fireEvent.click(screen.getByLabelText("Add identity filter"));

    expect(screen.getAllByText("Alice")).toHaveLength(1);
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "That identity is already included."
    );
  });

  it("keeps duplicate feedback until the matching identity is removed", () => {
    render(<Wrapper initial={["Alice", "other"]} />);
    const input = screen.getByPlaceholderText("Handle, ENS, or wallet address");
    fireEvent.change(input, { target: { value: " ALICE " } });
    fireEvent.click(screen.getByLabelText("Add identity filter"));

    fireEvent.click(
      screen.getByRole("button", { name: "Remove other from filters" })
    );
    expect(input).toHaveAccessibleDescription(
      "That identity is already included."
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Remove Alice from filters" })
    );
    expect(input).not.toHaveAccessibleDescription();
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears all wallets and their duplicate feedback", () => {
    render(<Wrapper initial={["a", "b"]} />);
    const input = screen.getByPlaceholderText("Handle, ENS, or wallet address");
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.click(screen.getByLabelText("Add identity filter"));
    fireEvent.click(screen.getByText("Clear all"));
    expect(screen.queryByText("a")).not.toBeInTheDocument();
    expect(input).not.toHaveAccessibleDescription();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByText("No identity filters added. Showing everyone.")
    ).toBeInTheDocument();
  });
});

describe("SearchWalletsDisplay button", () => {
  it("opens modal when search button clicked", () => {
    const setShow = jest.fn();
    render(
      <SearchWalletsDisplay
        searchWallets={[]}
        setSearchWallets={jest.fn()}
        setShowSearchModal={setShow}
      />
    );
    fireEvent.click(screen.getByRole("button"));
    expect(setShow).toHaveBeenCalledWith(true);
  });
});
