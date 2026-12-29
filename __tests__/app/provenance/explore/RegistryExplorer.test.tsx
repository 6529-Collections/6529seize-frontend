import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Address, Hex } from "viem";
import RegistryExplorer from "@/app/provenance/explore/_components/RegistryExplorer";
import { knownBuilds } from "@/lib/provenance-core/config/builds";
import { ChainMismatchError } from "@/lib/provenance-core/registry";
import type {
  Release,
  SubjectSummary,
  Version,
} from "@/lib/provenance-core/registry";
import {
  checkVersion,
  explorerClient,
  readHistory,
  readRecordById,
  readRecordPage,
  readRegistryView,
  type RegistryView,
} from "@/lib/provenance-site/explorer";
import { initialFromSearchParams } from "@/lib/provenance-site/explorerParams";

jest.mock("@/lib/provenance-site/explorer", () => ({
  ...jest.requireActual("@/lib/provenance-site/explorer"),
  explorerClient: jest.fn(() => ({})),
  readRegistryView: jest.fn(),
  readRecordById: jest.fn(),
  readRecordPage: jest.fn(),
  readHistory: jest.fn(),
  checkVersion: jest.fn(),
}));

const MUSEUM: Address = "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707";
const BETA3: Address = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
const BETA1: Address = "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03";
const SAFE: Address = "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68";
const ZERO: Address = "0x0000000000000000000000000000000000000000";
const ZERO32: Hex = `0x${"0".repeat(64)}`;
const TYPE_ID: Hex = `0x${"11".repeat(32)}`;
const SUBJECT: Hex = `0x${"22".repeat(32)}`;
const V1 = knownBuilds.find((build) => build.name === "v1.0.0")!;

function view(overrides: Partial<RegistryView> = {}): RegistryView {
  return {
    chainId: 1,
    registry: MUSEUM,
    block: { number: 12_300_000n, finalized: true },
    check: {
      hasCode: true,
      codeHash: V1.runtimeCodeHash,
      codeBytes: V1.runtimeCodeBytes,
      build: V1,
      interfaces: [],
    },
    overview: {
      owner: SAFE,
      pendingOwner: ZERO,
      frozen: false,
      frozenAt: 0,
      successor: ZERO,
      subjectCount: 1,
      sequenceCount: 1,
      releaseCount: 1,
      openReleaseId: 0,
      deletionCount: 0,
      schemaCount: 0,
      recordTypeCount: 1,
      canonicalizationCount: 0,
      ownerCount: 1,
      publisherChangeCount: 0,
    },
    owner: { kind: "safe", owners: [SAFE, SAFE, SAFE], threshold: 2 },
    registrations: {
      canonicalizations: [],
      recordTypes: [{ id: TYPE_ID, literal: "PRV_ENTITY", registeredAt: 1 }],
      schemas: [],
    },
    releases: [
      {
        releaseId: 1,
        isSealed: true,
        openedAt: 1_796_400_000,
        sealedAt: 1_796_410_000,
        firstSequence: 1,
        recordCount: 1,
        openedBy: SAFE,
        sealedBy: SAFE,
        manifestCid: "0x",
        manifestHash: {
          algorithm: 1,
          digest: ZERO32,
          canonicalizationId: ZERO32,
        },
        rootCid: "0x",
        arweaveId: ZERO32,
        sourceCommit: "0x0000000000000000000000000000000000000000",
        label: "Catalog release 1",
      } as Release,
    ],
    ...overrides,
  };
}

const latest = {
  version: 1,
  sequence: 1,
  releaseId: 1,
  schemaId: ZERO32,
  contentHash: { algorithm: 1, digest: ZERO32, canonicalizationId: ZERO32 },
  effectiveAt: 1_796_400_000n,
  publishedAt: 1_796_400_000,
  publisher: SAFE,
  deleted: false,
  deletionId: 0,
  cid: "0x01551220",
  arweaveId: ZERO32,
  label: "Casey Reas",
} as unknown as Version;

const summary: SubjectSummary = {
  id: SUBJECT,
  subject: {
    recordType: TYPE_ID,
    versionCount: 1,
    firstSequence: 1,
    deleted: false,
    liveVersionCount: 1,
    deletionId: 0,
  },
  latest,
};

beforeEach(() => {
  window.history.replaceState(null, "", "/provenance/explore");
  jest.mocked(explorerClient).mockClear();
  jest.mocked(readRegistryView).mockReset();
  jest.mocked(readRecordById).mockReset();
  jest.mocked(readRecordPage).mockReset().mockResolvedValue([summary]);
  jest.mocked(readHistory).mockReset();
  jest.mocked(readHistory).mockResolvedValue([latest]);
  jest.mocked(checkVersion).mockReset().mockResolvedValue({
    status: "matches",
    reason: "match",
    url: "https://ipfs.6529.io/ipfs/x",
    size: 120,
  });
});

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

  it("filters by label and record type at the current block before checking files", async () => {
    const user = userEvent.setup();
    const registry = view();
    const other: Hex = `0x${"33".repeat(32)}`;
    jest.mocked(readRegistryView).mockResolvedValue({
      status: "ok",
      view: {
        ...registry,
        overview: { ...registry.overview, subjectCount: 2 },
      },
    });
    jest.mocked(readRecordPage).mockResolvedValue([
      summary,
      {
        ...summary,
        id: other,
        subject: { ...summary.subject, recordType: other },
        latest: { ...latest, label: "Reas archive" },
      },
    ]);
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Reas archive");
    const field = screen.getByRole("searchbox", { name: "Label" });
    await user.type(field, "REAS");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Record type" }),
      TYPE_ID
    );
    expect(screen.getByText("Casey Reas")).toBeVisible();
    expect(screen.queryByText("Reas archive")).not.toBeInTheDocument();
    expect(readRecordPage).toHaveBeenCalledTimes(1);
    await user.click(
      screen.getByRole("button", { name: "Check every record on this page" })
    );
    expect(checkVersion).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("Reas archive")).toBeVisible();
  });

  it("skips empty pages in bounded steps and keeps matching on the same block", async () => {
    const user = userEvent.setup();
    const registry = view();
    jest.mocked(readRegistryView).mockResolvedValue({
      status: "ok",
      view: {
        ...registry,
        overview: { ...registry.overview, subjectCount: 250 },
      },
    });
    jest.mocked(readRecordPage).mockImplementation(async (_, __, page) =>
      page === 9
        ? [{ ...summary, latest: { ...latest, label: "Squiggle" } }]
        : [summary]
    );
    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    await screen.findByText("Casey Reas");
    await user.type(screen.getByRole("searchbox", { name: "Label" }), "squi");
    const next = screen.getByRole("button", { name: "Next page" });
    expect(screen.getByText("No results")).toBeVisible();
    await user.click(next);
    expect(await screen.findByText("Page 9 of 10")).toBeVisible();
    expect(readRecordPage).toHaveBeenCalledTimes(9);
    expect(screen.getByText("No results")).toBeVisible();
    await user.click(next);
    expect(await screen.findByText("Squiggle")).toBeVisible();
    expect(readRecordPage).toHaveBeenLastCalledWith(
      expect.anything(),
      MUSEUM,
      9,
      250,
      12_300_000n
    );
    expect(next).toBeDisabled();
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

  it("pre-populates and opens a record automatically when the link carries a subject parameter", async () => {
    const user = userEvent.setup();
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    jest.mocked(readRecordById).mockResolvedValue(summary);

    window.history.replaceState(
      null,
      "",
      `/provenance/explore?subject=${SUBJECT}`
    );
    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "1",
          registry: MUSEUM,
          subject: SUBJECT,
        })}
      />
    );

    expect(
      await screen.findByRole("heading", { name: "Casey Reas" })
    ).toBeVisible();
    expect(readRecordById).toHaveBeenCalledWith(
      expect.anything(),
      MUSEUM,
      SUBJECT,
      12_300_000n
    );
    expect(readHistory).toHaveBeenCalledWith(
      expect.anything(),
      MUSEUM,
      SUBJECT,
      1,
      12_300_000n
    );
    expect(screen.getByLabelText("Find a record by subject ID")).toHaveValue(
      SUBJECT
    );
    expect(
      screen.getByRole("button", { name: "Hide the versions" })
    ).toBeInTheDocument();
    // Arrival read keeps the visitor's link intact and does not force the custom form open.
    expect(window.location.search).toBe(`?subject=${SUBJECT}`);
    expect(screen.getByLabelText("Registry address")).not.toBeVisible();

    // Clearing the subject lookup removes subject from the URL.
    await user.click(
      screen.getByRole("button", { name: "Back to all records" })
    );
    expect(window.location.pathname + window.location.search).toBe(
      `/provenance/explore?chain=1&registry=${MUSEUM}`
    );
  });

  it("updates the URL when looking up or selecting a record and clears it when switching registries", async () => {
    const user = userEvent.setup();
    jest
      .mocked(readRegistryView)
      .mockResolvedValueOnce({ status: "ok", view: view() })
      .mockResolvedValueOnce({
        status: "ok",
        view: view({ chainId: 11155111, registry: BETA3 }),
      });
    jest.mocked(readRecordById).mockResolvedValue(summary);

    render(<RegistryExplorer initial={initialFromSearchParams({})} />);
    expect(await screen.findByText("Casey Reas")).toBeVisible();

    // Expanding a record in the list updates the URL with its subject ID.
    await user.click(screen.getByRole("button", { name: "Show the versions" }));
    expect(window.location.pathname + window.location.search).toBe(
      `/provenance/explore?chain=1&registry=${MUSEUM}&subject=${SUBJECT}`
    );

    // Collapsing that record clears the subject parameter from the URL.
    await user.click(screen.getByRole("button", { name: "Hide the versions" }));
    expect(window.location.pathname + window.location.search).toBe(
      `/provenance/explore?chain=1&registry=${MUSEUM}`
    );

    // Looking up a record by subject ID puts subject in the URL.
    const input = screen.getByLabelText("Find a record by subject ID");
    await user.click(input);
    await user.paste(SUBJECT);
    await user.click(screen.getByRole("button", { name: "Find" }));
    await waitFor(() =>
      expect(window.location.pathname + window.location.search).toBe(
        `/provenance/explore?chain=1&registry=${MUSEUM}&subject=${SUBJECT}`
      )
    );

    // Switching to another registry drops the previous registry's subject parameter.
    await user.click(screen.getByText(/Sepolia test registries/u));
    await user.click(
      screen.getByRole("button", { name: /contract v1\.0\.0-beta\.3/u })
    );
    await waitFor(() =>
      expect(window.location.pathname + window.location.search).toBe(
        `/provenance/explore?chain=11155111&registry=${BETA3}`
      )
    );
  });

  it("keeps the custom form closed when only the link's subject parameter is invalid", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });

    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "1",
          registry: MUSEUM,
          subject: "not-a-subject",
        })}
      />
    );

    expect(await screen.findByText("Casey Reas")).toBeVisible();
    expect(screen.getByLabelText("Registry address")).not.toBeVisible();
  });

  it("resets subject search when a query-only navigation removes ?subject=", async () => {
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    jest.mocked(readRecordById).mockResolvedValue(summary);

    const { rerender } = render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "1",
          registry: MUSEUM,
          subject: SUBJECT,
        })}
      />
    );

    expect(
      await screen.findByRole("button", { name: "Back to all records" })
    ).toBeVisible();
    expect(screen.getByLabelText("Find a record by subject ID")).toHaveValue(
      SUBJECT
    );

    rerender(<RegistryExplorer initial={initialFromSearchParams({})} />);

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Back to all records" })
      ).not.toBeInTheDocument()
    );
    expect(screen.getByLabelText("Find a record by subject ID")).toHaveValue(
      ""
    );
  });

  it("keeps the pending link endpoint offer after a subject-only URL rewrite", async () => {
    const user = userEvent.setup();
    jest
      .mocked(readRegistryView)
      .mockResolvedValue({ status: "ok", view: view() });
    jest.mocked(readRecordById).mockResolvedValue(summary);

    render(
      <RegistryExplorer
        initial={initialFromSearchParams({
          chain: "1",
          registry: MUSEUM,
          rpc: "https://custom.rpc.example",
        })}
      />
    );

    expect(
      await screen.findByRole("button", {
        name: /Read through custom\.rpc\.example instead/i,
      })
    ).toBeVisible();

    const input = screen.getByLabelText("Find a record by subject ID");
    await user.click(input);
    await user.paste(SUBJECT);
    await user.click(screen.getByRole("button", { name: "Find" }));

    await waitFor(() =>
      expect(window.location.pathname + window.location.search).toBe(
        `/provenance/explore?chain=1&registry=${MUSEUM}&subject=${SUBJECT}`
      )
    );

    // Updating the address bar must not trigger another registry read.
    expect(readRegistryView).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole("button", {
        name: /Read through custom\.rpc\.example instead/i,
      })
    ).toBeVisible();
  });
});
