import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { isValidElement, type ComponentProps, type ReactNode } from "react";

import AiPinnedPage from "@/components/ai-page/pinned/AiPinnedPage";
import AiPinnedView from "@/components/ai-page/pinned/AiPinnedView";
import { getAiPinnedSnapshot } from "@/lib/ai-page/pinned";
import { aiPinnedLinksOutside } from "@/__tests__/utils/aiPinnedLinks";

type ViewProps = ComponentProps<typeof AiPinnedView>;

/** The props the page gives the client table. */
function viewProps(node: ReactNode): ViewProps | null {
  if (Array.isArray(node)) {
    for (const child of node as ReactNode[]) {
      const found = viewProps(child);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  if (node.type === AiPinnedView) return node.props as ViewProps;
  return viewProps((node.props as { children?: ReactNode }).children);
}

describe("AiPinnedView's license gate", () => {
  const snapshot = getAiPinnedSnapshot();
  const conditional = snapshot.entries.filter(
    (e) => e.license.class === "conditional" && !e.license.territories
  );
  const first = conditional[0]!;
  const second = conditional[1]!;
  const limited = snapshot.entries.find((e) => e.license.territories)!;
  const props = viewProps(AiPinnedPage())!;
  const pick = new Set([first.name, second.name, limited.name]);
  const rows = props.rows.filter((row) => pick.has(row.name));
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url: string) => {
      const name = decodeURIComponent(url.split("/").pop()!);
      const entry = snapshot.entries.find((e) => e.name === name)!;
      // jsdom has no Response: the view reads only ok and json().
      return {
        ok: true,
        status: 200,
        json: async () => ({
          name,
          filesCid: entry.filesCid,
          manifestCid: entry.manifestCid,
          files: [["model.gguf", "weights", 1000, entry.manifestCid]],
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  it("loads a conditional entry's CIDs only for the row whose license is accepted", async () => {
    const user = userEvent.setup();
    render(<AiPinnedView {...props} rows={rows} />);
    expect(document.body.textContent).not.toContain(first.manifestCid);

    await user.click(
      screen.getByRole("button", { name: `Show details: ${first.name}` })
    );
    await user.click(
      screen.getByRole("button", { name: `Show details: ${second.name}` })
    );
    // Opening a conditional row asks the server for nothing.
    expect(fetchMock).not.toHaveBeenCalled();

    const detail = document.getElementById(`pinned-${first.name}`)!;
    await user.click(
      within(detail).getByRole("button", { name: "I accept the license" })
    );
    await waitFor(() =>
      expect(document.body.textContent).toContain(first.filesCid)
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/ai/models/pinned/files/${first.name}`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ accept: true });
    // The other conditional row is still waiting for its own acceptance.
    expect(document.body.textContent).not.toContain(second.filesCid);
    expect(
      within(document.getElementById(`pinned-${second.name}`)!).getByRole(
        "button",
        { name: "I accept the license" }
      )
    ).toBeTruthy();
  });

  it("announces each loading text in an output element", async () => {
    // A fetch that never answers keeps both loading texts on screen.
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const open = props.rows.find((row) => row.filesCid)!;
    const user = userEvent.setup();
    render(<AiPinnedView {...props} rows={[open, ...rows]} />);
    await user.click(
      screen.getByRole("button", { name: `Show details: ${open.name}` })
    );
    await user.click(
      screen.getByRole("button", { name: `Show details: ${first.name}` })
    );
    await user.click(
      within(document.getElementById(`pinned-${first.name}`)!).getByRole(
        "button",
        { name: "I accept the license" }
      )
    );
    // An output element has the status role, which screen readers announce.
    const statuses = screen.getAllByRole("status");
    for (const text of ["Loading the files…", "Loading the CIDs…"]) {
      const found = screen.getAllByText(text);
      expect(found.map((element) => element.tagName)).toEqual(
        found.map(() => "OUTPUT")
      );
      for (const element of found) {
        expect(statuses).toContain(element);
      }
    }
  });

  it("says a converted entry was converted, with or without a source link", async () => {
    const converted = props.rows.filter((row) => row.converted);
    const unlinked = converted.find((row) => !row.sourceUrl)!;
    const linked = converted.find((row) => row.sourceUrl)!;
    const user = userEvent.setup();
    render(<AiPinnedView {...props} rows={[unlinked, linked]} />);
    for (const row of [unlinked, linked]) {
      await user.click(
        screen.getByRole("button", { name: `Show details: ${row.name}` })
      );
      expect(
        within(document.getElementById(`pinned-${row.name}`)!).getByText(
          /^6529 converted these files/
        )
      ).toBeInTheDocument();
    }
  });

  it("offers no acceptance, and asks for nothing, for a territory-limited entry", async () => {
    const user = userEvent.setup();
    render(<AiPinnedView {...props} rows={rows} />);
    await user.click(
      screen.getByRole("button", { name: `Show details: ${limited.name}` })
    );
    const detail = document.getElementById(`pinned-${limited.name}`)!;
    expect(
      within(detail).queryByRole("button", { name: "I accept the license" })
    ).toBeNull();
    expect(detail.textContent).toContain("doesn't offer this model's CIDs");
    expect(
      within(detail).getByRole("link", { name: /Hugging Face/ })
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("links only the hosts it may from opened rows, and no limited model's CID", async () => {
    // One opened row of each kind: each distinct license link, every
    // territory-limited row and a conditional one. The test of the page
    // checks every license and Hugging Face URL in the data.
    const seen = new Set<string | null>();
    const sample = props.rows.filter((row) => {
      if (row.territories || row.name === first.name) return true;
      if (seen.has(row.licenseUrl)) return false;
      seen.add(row.licenseUrl);
      return true;
    });
    render(<AiPinnedView {...props} rows={sample} />);
    for (const button of screen.getAllByRole("button", {
      name: /^Show details: /,
    })) {
      fireEvent.click(button);
    }
    const open = sample.filter((row) => row.filesCid).length;
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(open));
    await waitFor(() =>
      expect(document.body.textContent).not.toContain("Loading")
    );
    const html = document.body.innerHTML;
    expect(aiPinnedLinksOutside(html)).toEqual([]);
    // Opened rows show the license and not-offered links too.
    expect(html).toContain('href="https://www.apache.org/');
    expect(html).toContain("Get it from Hugging Face");
    for (const entry of snapshot.entries.filter((e) => e.license.territories)) {
      expect(html).not.toContain(entry.filesCid);
      expect(html).not.toContain(entry.manifestCid);
    }
    expect(html).not.toContain(snapshot.source.indexCid);
  });
});
