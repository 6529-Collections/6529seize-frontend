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
import { aiPinnedCountryWords } from "@/components/ai-page/pinned/AiPinnedGate";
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
  // The files route's answer to a territory-limited entry's GET: 403 where
  // its license applies, 451 where it doesn't, with the country.
  let check: {
    status: number;
    country: string | null;
    countedWith?: string;
  } = { status: 451, country: "DE" };

  beforeEach(() => {
    check = { status: 451, country: "DE" };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const name = decodeURIComponent(url.split("/").pop()!);
      const entry = snapshot.entries.find((e) => e.name === name)!;
      if (entry.license.territories && init?.method !== "POST") {
        return {
          ok: false,
          status: check.status,
          json: async () => ({
            error: "refused",
            country: check.country,
            ...(check.countedWith ? { countedWith: check.countedWith } : {}),
          }),
        };
      }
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

  const openLimited = async () => {
    const user = userEvent.setup();
    render(<AiPinnedView {...props} rows={rows} />);
    expect(
      screen.getAllByText("Depends on where you are").length
    ).toBeGreaterThan(0);
    await user.click(
      screen.getByRole("button", { name: `Show details: ${limited.name}` })
    );
    const detail = document.getElementById(`pinned-${limited.name}`)!;
    await waitFor(() =>
      expect(detail.textContent).not.toContain("Checking whether")
    );
    return { user, detail };
  };

  it("offers no acceptance for a territory-limited entry where its license doesn't apply", async () => {
    const { detail } = await openLimited();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![1]).toBeUndefined();
    expect(
      within(detail).queryByRole("button", { name: "I accept the license" })
    ).toBeNull();
    expect(detail.textContent).toContain(
      "Your network address places you in Germany, so this site doesn't offer you its CIDs."
    );
    expect(
      within(detail).getByRole("link", { name: /Hugging Face/ })
    ).toBeTruthy();
    expect(screen.getByText("Not offered where you are")).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(limited.manifestCid);
  });

  it("says which group it counts a country with", async () => {
    check = { status: 451, country: "JE", countedWith: "GB" };
    const { detail } = await openLimited();
    expect(detail.textContent).toContain(
      "Your network address places you in Jersey"
    );
    expect(detail.textContent).toContain(
      "This site counts Jersey with the United Kingdom."
    );
  });

  it("puts the article before a country's name where English uses one", async () => {
    expect(aiPinnedCountryWords("US")).toBe("the United States");
    expect(aiPinnedCountryWords("GB")).toBe("the United Kingdom");
    expect(aiPinnedCountryWords("NL")).toBe("the Netherlands");
    expect(aiPinnedCountryWords("IM")).toBe("the Isle of Man");
    // The other parts a group counts, and an allowed country, that take it.
    expect(aiPinnedCountryWords("VI")).toBe("the U.S. Virgin Islands");
    expect(aiPinnedCountryWords("MP")).toBe("the Northern Mariana Islands");
    expect(aiPinnedCountryWords("AX")).toBe("the Åland Islands");
    expect(aiPinnedCountryWords("UM")).toBe("the U.S. Outlying Islands");
    expect(aiPinnedCountryWords("PH")).toBe("the Philippines");
    expect(aiPinnedCountryWords("DE")).toBe("Germany");
    expect(aiPinnedCountryWords("JE")).toBe("Jersey");
    expect(aiPinnedCountryWords(null)).toBeNull();

    check = { status: 451, country: "IM", countedWith: "GB" };
    const { detail } = await openLimited();
    expect(detail.textContent).toContain(
      "Your network address places you in the Isle of Man"
    );
    expect(detail.textContent).toContain(
      "This site counts the Isle of Man with the United Kingdom."
    );
  });

  it("says in the United States where a license excludes it", async () => {
    check = { status: 451, country: "US" };
    const { detail } = await openLimited();
    expect(detail.textContent).toContain(
      "Your network address places you in the United States, so"
    );
  });

  it("adds no such line for a country its group names", async () => {
    const { detail } = await openLimited();
    expect(detail.textContent).toContain("places you in Germany");
    expect(detail.textContent).not.toContain("This site counts");
  });

  it("says so when the site couldn't tell the visitor's country", async () => {
    check = { status: 451, country: null };
    const { detail } = await openLimited();
    expect(detail.textContent).toContain(
      "This site couldn't tell your country from your network address"
    );
    expect(
      within(detail).queryByRole("button", { name: "I accept the license" })
    ).toBeNull();
  });

  it("offers the license, then the CIDs, where a territory-limited entry's license applies", async () => {
    check = { status: 403, country: "JP" };
    const { user, detail } = await openLimited();
    expect(detail.textContent).toContain(
      "Your network address places you in Japan, where its license applies."
    );
    expect(document.body.innerHTML).not.toContain(limited.manifestCid);
    await user.click(
      within(detail).getByRole("button", { name: "I accept the license" })
    );
    await waitFor(() =>
      expect(document.body.innerHTML).toContain(limited.manifestCid)
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ accept: true }),
    });
  });

  it("checks again from the open row after a failed check", async () => {
    check = { status: 500, country: null };
    const { user, detail } = await openLimited();
    expect(within(detail).getByRole("alert").textContent).toContain(
      "couldn't check where you are"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The row's own button checks again.
    check = { status: 403, country: "JP" };
    await user.click(
      within(detail).getByRole("button", { name: "Check again" })
    );
    await waitFor(() =>
      expect(
        within(detail).getByRole("button", { name: "I accept the license" })
      ).toBeTruthy()
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Focus stays in the row's gate, not lost to the page.
    expect(document.activeElement).not.toBe(document.body);
    expect(detail.contains(document.activeElement)).toBe(true);
  });

  it("checks again from the CID cell's button on an open row whose check failed", async () => {
    check = { status: 500, country: null };
    const { user, detail } = await openLimited();
    expect(within(detail).getByRole("alert")).toBeTruthy();

    check = { status: 451, country: "DE" };
    await user.click(
      screen.getByRole("button", { name: "Depends on where you are" })
    );
    await waitFor(() =>
      expect(detail.textContent).toContain("places you in Germany")
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Not offered where you are")).toBeTruthy();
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
    // Open rows load their files; territory-limited rows check the country.
    const open = sample.filter((row) => row.filesCid || row.territories).length;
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
