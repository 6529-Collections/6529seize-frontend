import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import type { Hex } from "viem";
import { HomeVerify } from "@/app/museum/network/_home/HomeVerify";
import type {
  VerifyFailure,
  VerifyResult,
} from "@/app/museum/network/_home/verifyInBrowser";

const mockVerify = jest.fn<Promise<VerifyResult>, [unknown]>();

// The real module reads the chain; the component only needs its result or its error.
jest.mock("@/app/museum/network/_home/verifyInBrowser", () => ({
  verifyInBrowser: (options: unknown) => mockVerify(options),
  isAbortError: (error: unknown) =>
    error instanceof DOMException && error.name === "AbortError",
  registryTrustFailureOf: (error: unknown) =>
    (error as { failure?: string }).failure ?? null,
}));

function failure(index: number, reason: VerifyFailure["reason"]) {
  return {
    subjectId: `0x${index.toString(16).padStart(64, "0")}` as Hex,
    label: `Record ${index}`,
    reason,
  };
}

function result(
  failed: readonly VerifyFailure[],
  declaration: VerifyResult["declaration"] = "verified"
): VerifyResult {
  return {
    declaration,
    verified: 3476 - failed.length,
    total: 3476,
    failed,
    blockNumber: 9_000_000,
    elapsedMs: 8_000,
  };
}

async function runVerify() {
  render(<HomeVerify />);
  fireEvent.click(screen.getByRole("button", { name: "Verify" }));
  return screen.findByRole("button", { name: "Verify again" });
}

/** The visible status line, not the screen-reader announcement. */
function statusLine(text: string): HTMLElement {
  const line = screen
    .getAllByText(text)
    .find((element) => !element.className.includes("tw-sr-only"));
  if (line === undefined) throw new Error(text);
  return line;
}

describe("HomeVerify", () => {
  beforeEach(() => mockVerify.mockReset());

  afterEach(() => {
    act(() => saveLanguagePreference(null));
  });

  it("announces completion in the current language without reading each record", async () => {
    await loadLocaleMessages("de-DE");
    saveLanguagePreference("en-US");
    let finish!: (value: VerifyResult) => void;
    mockVerify.mockImplementationOnce(
      (options) =>
        new Promise<VerifyResult>((resolve) => {
          finish = resolve;
          const { onProgress } = options as {
            onProgress: (progress: unknown) => void;
          };
          onProgress({ phase: "records", done: 10, total: 3476 });
        })
    );
    const { container } = render(<HomeVerify />);
    const live = container.querySelector('[aria-live="polite"]');
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByText("Checked 10 of 3,476 records");
    expect(live).toHaveTextContent("Reading the registry");
    act(() => saveLanguagePreference("de-DE"));
    expect(live).toHaveTextContent("Register wird gelesen");
    await act(async () => {
      finish(result([]));
      await Promise.resolve();
    });
    expect(live).toHaveTextContent(
      "3.476 von 3.476 Einträgen in 8 Sekunden geprüft."
    );
    act(() => saveLanguagePreference("en-US"));
    expect(live).toHaveTextContent(
      "Verified 3,476 of 3,476 records in 8 seconds."
    );
    expect(mockVerify).toHaveBeenCalledTimes(1);
  });

  it("stops a run, and the next run shows its own result", async () => {
    // Run A reports progress, then ends with an AbortError when stopped.
    mockVerify.mockImplementationOnce(
      (options) =>
        new Promise<VerifyResult>((_resolve, reject) => {
          const { signal, onProgress } = options as {
            signal: AbortSignal;
            onProgress: (progress: unknown) => void;
          };
          onProgress({ phase: "records", done: 10, total: 3476 });
          signal.addEventListener("abort", () =>
            reject(new DOMException("Verification stopped", "AbortError"))
          );
        })
    );
    mockVerify.mockResolvedValueOnce(result([]));
    render(<HomeVerify />);
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
    expect(
      (await screen.findAllByText(/^Stopped after 10 of 3,476 records\.$/u))
        .length
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Verify again" }));
    await screen.findByRole("button", { name: "Verify again" });
    expect(
      statusLine("Verified 3,476 of 3,476 records in 8 seconds.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Stopped after/u)).toBeNull();
    expect(mockVerify).toHaveBeenCalledTimes(2);
  });

  it("reports a full pass in the result's own tone, with no list", async () => {
    mockVerify.mockResolvedValue(result([]));
    await runVerify();
    const line = statusLine("Verified 3,476 of 3,476 records in 8 seconds.");
    expect(line).toHaveClass("tw-text-iron-50");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("styles a partial result as a failure and lists each record with its reason", async () => {
    mockVerify.mockResolvedValue(
      result([failure(1, "digest"), failure(2, "cidUnchecked")])
    );
    await runVerify();
    expect(statusLine("2 of 3,476 records failed the check.")).toHaveClass(
      "tw-text-error"
    );
    const list = screen.getByRole("list", {
      name: "Records that failed the check",
    });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toEqual([
      "Record 1: its contents do not match the digest stored on chain",
      "Record 2: its contents match the digest, but the check cannot confirm that its IPFS address holds them",
    ]);
  });

  it("names the first ten failed records and counts the rest", async () => {
    mockVerify.mockResolvedValue(
      result(
        Array.from({ length: 12 }, (_, index) => failure(index, "unavailable"))
      )
    );
    await runVerify();
    const items = within(
      screen.getByRole("list", { name: "Records that failed the check" })
    ).getAllByRole("listitem");
    expect(items).toHaveLength(11);
    expect(items[0]).toHaveTextContent(
      "Record 0: its contents could not be fetched"
    );
    expect(items[10]).toHaveTextContent("2 more failed the check.");
  });

  it.each<[VerifyResult["declaration"], string]>([
    [
      "missing",
      "Verify found no registry declaration, so no record counts as verified.",
    ],
    [
      "mismatch",
      "The registry declaration did not pass the check, so no record counts as verified.",
    ],
    [
      "multiple",
      "Verify found more than one registry declaration, so no record counts as verified.",
    ],
  ])(
    "states a %s registry declaration as the result, with the records it leaves unverified",
    async (declaration, sentence) => {
      mockVerify.mockResolvedValue(
        result([failure(1, "declaration"), failure(2, "digest")], declaration)
      );
      await runVerify();
      expect(statusLine(sentence)).toHaveClass("tw-text-error");
      const list = screen.getByRole("list", {
        name: "Records that failed the check",
      });
      expect(
        within(list)
          .getAllByRole("listitem")
          .map((item) => item.textContent)
      ).toEqual([
        "Record 1: its contents match the digest, but the registry declaration check failed",
        "Record 2: its contents do not match the digest stored on chain",
      ]);
    }
  );

  it("reports a registry the Museum does not name as a failure", async () => {
    mockVerify.mockRejectedValue(
      Object.assign(new Error("registry_wrong_owner"), { failure: "owner" })
    );
    await runVerify();
    expect(
      statusLine(
        "The registry's owner is not the account the Museum names, so no record was checked."
      )
    ).toHaveClass("tw-text-error");
  });
});
