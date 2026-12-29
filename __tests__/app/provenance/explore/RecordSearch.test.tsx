import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Hex } from "viem";
import RegistryExplorer from "@/app/provenance/explore/_components/RegistryExplorer";
import {
  checkVersion,
  readHistory,
  readRecordPage,
  readRecordById,
  readRegistryView,
} from "@/lib/provenance-site/explorer";
import { initialFromSearchParams } from "@/lib/provenance-site/explorerParams";
import {
  BETA3,
  latest,
  MUSEUM,
  resetExplorer,
  SUBJECT,
  summary,
  TYPE_ID,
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

describe("Registry record search", () => {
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
    expect(screen.getByRole("option", { name: "All" })).toBeVisible();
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

    // The record is still selected when only its history is hidden.
    await user.click(screen.getByRole("button", { name: "Hide the versions" }));
    expect(window.location.search).toBe(`?subject=${SUBJECT}`);
    expect(readRecordById).toHaveBeenCalledTimes(1);

    // Clearing the subject lookup removes subject from the URL.
    await user.click(
      screen.getByRole("button", { name: "Back to all records" })
    );
    expect(window.location.pathname + window.location.search).toBe(
      `/provenance/explore?chain=1&registry=${MUSEUM}`
    );
  });

  it("shares the last open history without restarting the registry session", async () => {
    const user = userEvent.setup();
    const registry = view();
    const other: Hex = `0x${"33".repeat(32)}`;
    const selected = () =>
      new URLSearchParams(window.location.search).get("subject");
    jest.mocked(readRegistryView).mockResolvedValue({
      status: "ok",
      view: {
        ...registry,
        overview: { ...registry.overview, subjectCount: 2 },
      },
    });
    jest.mocked(readRecordPage).mockResolvedValue([
      summary,
      { ...summary, id: other, latest: { ...latest, label: "Second record" } },
    ]);
    const { rerender } = render(
      <RegistryExplorer initial={initialFromSearchParams({})} />
    );
    const [first, second] = await screen.findAllByRole("button", {
      name: "Show the versions",
    });
    if (!first || !second) throw new Error("Expected two records");
    await user.click(first);
    expect(selected()).toBe(SUBJECT);
    await user.click(second);
    expect(selected()).toBe(other);
    rerender(<RegistryExplorer initial={initialFromSearchParams({})} />);
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(second).toHaveAttribute("aria-expanded", "true");

    await user.click(second);
    expect(selected()).toBe(SUBJECT);
    expect(first).toHaveAttribute("aria-expanded", "true");
    await user.click(first);
    expect(selected()).toBeNull();
    expect(readRegistryView).toHaveBeenCalledTimes(1);
    expect(readRecordPage).toHaveBeenCalledTimes(1);
    expect(readHistory).toHaveBeenCalledTimes(2);
    expect(readRecordById).not.toHaveBeenCalled();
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
