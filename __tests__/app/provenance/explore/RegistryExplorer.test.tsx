import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Address, Hex } from "viem";
import RegistryExplorer from "@/app/provenance/explore/_components/RegistryExplorer";
import { ChainMismatchError } from "@/lib/provenance-core/registry";
import {
  checkVersion,
  explorerClient,
  readRecordById,
  readRegistryView,
} from "@/lib/provenance-site/explorer";
import { initialFromSearchParams } from "@/lib/provenance-site/explorerParams";
import {
  BETA1,
  BETA3,
  latest,
  MUSEUM,
  resetExplorer,
  SUBJECT,
  summary,
  view,
} from "./registryFixture";

jest.mock("@/lib/provenance-site/explorer", () => ({
  ...jest.requireActual("@/lib/provenance-site/explorer"),
  explorerClient: jest.fn(() => ({})),
  readRegistryView: jest.fn(),
  readRecordById: jest.fn(),
  readRecordPage: jest.fn(),
  readHistory: jest.fn(),
  checkVersion: jest.fn(),
}));

beforeEach(resetExplorer);

describe("RegistryExplorer", () => {
  it("reads the Museum's registry on open and shows what it holds", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);

    expect(await screen.findByText("Safe, 2 of 3 signers")).toBeInTheDocument();
    expect(readRegistryView).toHaveBeenCalledWith(expect.anything(), 1, MUSEUM);
    // The read made on arrival keeps the link the visitor came with.
    expect(window.location.search).toBe("");
    expect(screen.getByText("Release", { selector: "dt" })).toBeVisible();
    expect(screen.getByText("Record", { selector: "dt" })).toBeVisible();
    expect(screen.getByText("Version", { selector: "dt" })).toBeVisible();
    expect(screen.getByText("Deletions", { selector: "dt" })).toBeVisible();
    expect(screen.getByText(/Finalized block 12,300,000/u)).toBeVisible();
    expect(screen.getByText("Safe, 2 of 3 signers")).not.toBeVisible();
    expect(screen.getByText("Catalog release 1")).not.toBeVisible();
    await userEvent.click(screen.getByText("Registry details"));
    await userEvent.click(screen.getByText("Releases and registrations"));
    expect(screen.getByText("Catalog release 1")).toBeVisible();
    const summarySection = screen.getByRole("region", { name: "Registry" });
    expect(within(summarySection).getByText("v1.0.0")).toBeInTheDocument();
    expect(
      within(summarySection).getByRole("link", {
        name: "Source code of v1.0.0",
      })
    ).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections/6529-provenance/tree/v1.0.0"
    );
    expect(screen.getByText("Catalog release 1")).toBeInTheDocument();
    expect(screen.getAllByText("PRV_ENTITY").length).toBeGreaterThan(0);
    expect(await screen.findByText("Casey Reas")).toBeInTheDocument();
  });

  it("copies the selected address and leaves the original link intact", async () => {
    const user = userEvent.setup();
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await user.click(
      await screen.findByRole("button", { name: "Copy address" })
    );
    expect(await navigator.clipboard.readText()).toBe(MUSEUM);
    expect(screen.getByText("Copied")).toBeVisible();
    expect(window.location.search).toBe("");
  });

  it("offers a return to the record list only during a subject search", async () => {
    const user = userEvent.setup();
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    jest.mocked(readRecordById).mockResolvedValue(null);
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Casey Reas");
    expect(
      screen.queryByRole("button", { name: "Back to all records" })
    ).toBeNull();
    const input = screen.getByLabelText("Find a record by subject ID");
    await user.click(input);
    await user.paste(SUBJECT);
    await user.click(screen.getByRole("button", { name: "Find" }));
    expect(
      await screen.findByText(
        "The registry has no record with this subject ID."
      )
    ).toBeVisible();
    expect(readRecordById).toHaveBeenCalledWith(
      expect.anything(),
      MUSEUM,
      SUBJECT,
      12_300_000n
    );
    await user.click(
      screen.getByRole("button", { name: "Back to all records" })
    );
    expect(await screen.findByText("Casey Reas")).toBeVisible();
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();

    await user.paste(SUBJECT);
    await user.click(screen.getByRole("button", { name: "Find" }));
    await screen.findByText("The registry has no record with this subject ID.");
    screen.getByRole("button", { name: "Back to all records" }).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Casey Reas")).toBeVisible();
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();

    const nextSubject: Hex = `0x${"33".repeat(32)}`;
    jest.mocked(readRecordById).mockResolvedValue({
      ...summary,
      id: nextSubject,
      latest: { ...latest, label: "Another record" },
    });
    await user.paste(nextSubject);
    await user.keyboard("{Enter}");
    expect(
      await screen.findByRole("heading", { name: "Another record" })
    ).toBeVisible();
    expect(readRecordById).toHaveBeenLastCalledWith(
      expect.anything(),
      MUSEUM,
      nextSubject,
      12_300_000n
    );
  });

  it("checks every record on the page and counts the results", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Casey Reas");

    await userEvent.click(
      screen.getByRole("button", { name: "Check every record on this page" })
    );
    expect(
      await screen.findByText(
        "Checked 1. Matches: 1. Does not match: 0. Fetch failed or cannot be checked here: 0."
      )
    ).toBeInTheDocument();
    expect(checkVersion).toHaveBeenCalledWith(
      latest,
      expect.objectContaining({ recordTypes: expect.any(Array) }),
      1,
      MUSEUM
    );
    expect(screen.getAllByText("Matches").length).toBeGreaterThan(0);
  });

  it("shows a frozen registry's successor and opens it", async () => {
    jest
      .mocked(readRegistryView)
      .mockImplementation(async (_client, _chain, registry) =>
        registry === BETA1
          ? {
              status: "ok",
              view: view({
                chainId: 11155111,
                registry: BETA1,
                overview: {
                  ...view().overview,
                  frozen: true,
                  frozenAt: 1_796_423_916,
                  successor: BETA3,
                },
              }),
            }
          : {
              status: "ok",
              view: view({ chainId: 11155111, registry: BETA3 }),
            }
      );
    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "11155111",
          registry: BETA1,
        })}
      />
    );
    expect(
      await screen.findByText(
        /^Frozen on .+ UTC\. Nothing more can be published/u
      )
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Open the successor" })
    );
    await waitFor(() =>
      expect(readRegistryView).toHaveBeenLastCalledWith(
        expect.anything(),
        11155111,
        BETA3
      )
    );
  });

  it("labels a non-finalized block and preserves the live region after loading", async () => {
    jest.mocked(readRegistryView).mockResolvedValue({
      status: "ok",
      view: view({ block: { number: 12_300_000n, finalized: false } }),
    });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    const status = screen
      .getByText("Reading the registry…")
      .closest('[aria-live="polite"]');
    expect(status).toBeInTheDocument();
    expect(
      await screen.findByText(
        /Ethereum · Newest block 12,300,000.*reorganization/u
      )
    ).toBeVisible();
    expect(status).toBeInTheDocument();
    expect(status).not.toHaveClass("empty:tw-hidden");
  });

  it("retains the listed registry when retrying with the original endpoint", async () => {
    const user = userEvent.setup();
    jest
      .mocked(readRegistryView)
      .mockRejectedValueOnce(new ChainMismatchError(1, 11155111))
      .mockResolvedValueOnce({ status: "ok", view: view() });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Read the registry" }));
    expect(
      await screen.findByRole("heading", { name: "6529 Network Museum" })
    ).toBeVisible();
    expect(screen.getByLabelText("RPC endpoint")).toBeVisible();
    expect(screen.queryByText(/Custom RPC endpoint:/u)).toBeNull();
  });

  it("keeps endpoint corrections visible when retrying a failed read", async () => {
    const user = userEvent.setup();
    let complete!: () => void;
    const pending = new Promise<void>((resolve) => {
      complete = resolve;
    });
    jest
      .mocked(readRegistryView)
      .mockRejectedValueOnce(new ChainMismatchError(1, 11155111))
      .mockImplementationOnce(async () => {
        await pending;
        return { status: "ok", view: view() };
      });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByRole("alert");
    const rpc = screen.getByLabelText("RPC endpoint");
    await user.clear(rpc);
    await user.paste("https://rpc.example.org/mainnet");
    await user.click(screen.getByRole("button", { name: "Read the registry" }));
    expect(screen.getByText("Reading the registry…")).toBeVisible();
    expect(screen.getByLabelText("Registry address")).toBeVisible();
    complete();
    expect(
      await screen.findByRole("heading", { name: "Custom registry" })
    ).toBeVisible();
    expect(rpc).toBeVisible();
    expect(rpc).toHaveValue("https://rpc.example.org/mainnet");
  });

  it("says when the endpoint serves another chain", async () => {
    jest
      .mocked(readRegistryView)
      .mockRejectedValue(new ChainMismatchError(1, 11155111));
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    expect(
      await screen.findByText(
        "The endpoint serves chain 11155111, and the network chosen is chain 1. Enter an endpoint for chain 1 and read again."
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Registry address")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Read again" })
    ).toBeInTheDocument();
  });

  it("waits for an endpoint on a network without a preset", () => {
    render(
      <RegistryExplorer
        initial={initialFromSearchParams({ chain: "7777777" })}
      />
    );
    expect(
      screen.getByText(
        "Enter an RPC endpoint for chain 7777777 to read the registry."
      )
    ).toBeInTheDocument();
    expect(readRegistryView).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Chain ID")).toHaveValue("7777777");
  });

  it("names an address that does not parse", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Safe, 2 of 3 signers");
    await userEvent.click(screen.getByText("Custom registry or RPC endpoint"));
    const input = screen.getByLabelText("Registry address");
    await userEvent.clear(input);
    await userEvent.type(input, "0x1234");
    await userEvent.click(
      screen.getByRole("button", { name: "Read the registry" })
    );
    expect(
      screen.getByText(
        "Enter 0x followed by 40 hexadecimal characters. An address in mixed case needs a valid checksum."
      )
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it.each([
    {
      name: "AB5D",
      title: /^AB5D · The first 500 Art Blocks projects/u,
      registry: "0xAB5Db80B65b25eC637B7641Dc4050FB0323F1E62" as const,
      url: "https://ab5d.xyz/about/who/",
    },
    {
      name: "BD5D",
      title: /^BD5D · BrainDrops archive/u,
      registry: "0x924cc72E06A8C7F445E76e10ea2FB59A42012Cf6" as const,
      url: "https://bd5d.xyz/about/who/",
    },
  ])("opens $name independently", async ({ name, title, registry, url }) => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValueOnce({ status: "ok", view: view() })
      .mockResolvedValue({ status: "ok", view: view({ registry }) });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Safe, 2 of 3 signers");

    const known = screen.getByRole("group", { name: "Known registries" });
    const independent = within(
      screen.getByRole("group", { name: "Independent registries" })
    );
    expect(within(known).queryByText(title)).not.toBeInTheDocument();
    expect(independent.getByText(/does not imply endorsement/u)).toBeVisible();
    const operator = independent.getByRole("link", {
      name: `Who runs ${name}?`,
    });
    expect(operator).toHaveAttribute("href", url);
    expect(operator).not.toHaveAttribute("target");
    const entry = independent.getByRole("button", { name: title });
    expect(entry).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(entry);
    await waitFor(() =>
      expect(readRegistryView).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        registry
      )
    );
    expect(entry).toHaveAttribute("aria-pressed", "true");
    expect(window.location.pathname + window.location.search).toBe(
      `/provenance/explore?chain=1&registry=${registry}`
    );
  });

  it("lists the known registries and opens one", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Safe, 2 of 3 signers");
    const tests = screen.getByText("Sepolia test registries (5)");
    expect(tests.parentElement).not.toHaveAttribute("open");
    await userEvent.click(tests);
    await userEvent.click(
      screen.getByRole("button", {
        name: /^6529 Network Museum test registry, contract v1\.0\.0-beta\.1/u,
      })
    );
    await waitFor(() =>
      expect(readRegistryView).toHaveBeenLastCalledWith(
        expect.anything(),
        11155111,
        BETA1
      )
    );
    expect(window.location.pathname + window.location.search).toBe(
      `/provenance/explore?chain=11155111&registry=${BETA1}`
    );
  });
  it("identifies the custom endpoint after opting into a link's mainnet RPC", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "1",
          registry: MUSEUM,
          rpc: "https://rpc.example.org/mainnet",
        })}
      />
    );
    expect(
      await screen.findByRole("heading", { name: "6529 Network Museum" })
    ).toBeVisible();
    await userEvent.click(
      screen.getByRole("button", {
        name: "Read through rpc.example.org instead",
      })
    );
    expect(
      await screen.findByRole("heading", { name: "Custom registry" })
    ).toBeVisible();
    expect(
      screen.getByText(/Custom RPC endpoint: rpc.example.org/u)
    ).toBeVisible();
    expect(
      within(screen.getByRole("group", { name: "Known registries" })).getByRole(
        "button",
        { name: /^6529 Network Museum/u }
      )
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("reads a named network through its own endpoint and offers the link's", async () => {
    jest.mocked(readRegistryView).mockResolvedValue({
      status: "ok",
      view: view({ chainId: 11155111, registry: BETA3 }),
    });
    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "11155111",
          registry: BETA3,
          rpc: "https://rpc.example.org/sepolia",
        })}
      />
    );
    await screen.findByText("Safe, 2 of 3 signers");
    expect(explorerClient).toHaveBeenCalledTimes(1);
    expect(explorerClient).toHaveBeenCalledWith(
      11155111,
      "https://ethereum-sepolia-rpc.publicnode.com"
    );
    expect(
      screen.getByText(
        "The link names another RPC endpoint, rpc.example.org. The page reads through its own endpoint for Sepolia."
      )
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: "Read through rpc.example.org instead",
      })
    );
    await waitFor(() =>
      expect(explorerClient).toHaveBeenLastCalledWith(
        11155111,
        "https://rpc.example.org/sepolia"
      )
    );
    expect(
      screen.queryByRole("button", {
        name: "Read through rpc.example.org instead",
      })
    ).not.toBeInTheDocument();
  });

  it("reads nothing on arrival through a link's endpoint on a network without a preset", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view({ chainId: 7777777 }) });
    jest.mocked(readRecordById).mockResolvedValue(summary);
    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "7777777",
          registry: MUSEUM,
          subject: SUBJECT,
          rpc: "https://rpc.example.org",
        })}
      />
    );
    expect(
      screen.getByText(
        "The link fills in the RPC endpoint rpc.example.org. Every value this page reads from the chain comes through that endpoint, so read the registry only if you trust its host."
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText("RPC endpoint")).toHaveValue(
      "https://rpc.example.org/"
    );
    expect(readRegistryView).not.toHaveBeenCalled();
    expect(explorerClient).not.toHaveBeenCalled();
    expect(readRecordById).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Read the registry" })
    );
    await waitFor(() =>
      expect(readRegistryView).toHaveBeenCalledWith(
        expect.anything(),
        7777777,
        MUSEUM
      )
    );
    await screen.findByRole("button", { name: "Hide the versions" });
    expect(new URLSearchParams(window.location.search).get("subject")).toBe(
      SUBJECT
    );
    expect(explorerClient).toHaveBeenCalledWith(
      7777777,
      "https://rpc.example.org/"
    );
  });

  it("says when the registry's list of releases is cut", async () => {
    jest.mocked(readRegistryView).mockResolvedValue({
      status: "ok",
      view: view({ overview: { ...view().overview, releaseCount: 900 } }),
    });
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    expect(
      await screen.findByText("Showing the newest 1 of 900.")
    ).toBeInTheDocument();
  });
});
