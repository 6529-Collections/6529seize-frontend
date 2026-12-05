import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readableEdtf } from "@/components/museum/catalogue/standards/standardsText";
import {
  StandardsSection,
  StandardsSectionBody,
} from "@/components/museum/catalogue/standards/StandardsSection";
import { museumSiteOrigin } from "@/lib/museum/catalogue/siteOrigin";
import { exportStandard } from "@/lib/museum/catalogue/standardsExport";
import {
  artistInput,
  WORK_HREF,
  workStandards,
} from "@/__tests__/lib/museum/catalogue/standardsFixture";

// The browser's exporter: the real one, which a test can make fail.
jest.mock("@/lib/museum/catalogue/standardsExport", () => {
  const actual = jest.requireActual("@/lib/museum/catalogue/standardsExport");
  return { ...actual, exportStandard: jest.fn(actual.exportStandard) };
});

const browserExport = jest.mocked(exportStandard);

beforeEach(() => {
  browserExport.mockClear();
});

async function renderSection(
  standards: Parameters<typeof StandardsSectionBody>[0]["standards"]
) {
  const element = await StandardsSectionBody({ standards });
  return render(<>{element}</>);
}

describe("StandardsSection", () => {
  it("lists the authorities and classifications the records give, with the EDTF date", async () => {
    await renderSection(workStandards());
    expect(
      screen.getByRole("heading", { level: 2, name: "In museum standards" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Authorities and classifications" })
    ).toBeInTheDocument();
    expect(screen.getByText("Object type")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "photographs" })).toHaveAttribute(
      "href",
      "https://vocab.getty.edu/page/aat/300046300"
    );
    // A term with no label the site holds is named by its ID, never by a label of its own.
    expect(
      screen.getByRole("link", { name: "AAT 300010900" })
    ).toBeInTheDocument();
    expect(screen.getAllByText("Getty AAT")).toHaveLength(2);
    expect(screen.getByText("c. 1948")).toBeInTheDocument();
    expect(screen.getByText("EDTF 1948~")).toBeInTheDocument();
  });

  it("shows a plain year once, without repeating it as EDTF", async () => {
    await renderSection({ ...workStandards(), date: "2023" });
    expect(screen.getByText("2023")).toBeInTheDocument();
    expect(screen.queryByText("EDTF 2023")).toBeNull();
  });

  it("names an authority ID with no label by the bare ID, never as an AAT term", async () => {
    const base = workStandards();
    await renderSection({
      ...base,
      rows: [
        {
          key: "wikidata",
          terms: [
            {
              uri: "http://www.wikidata.org/entity/Q5006090",
              id: "Q5006090",
              label: null,
              href: "https://www.wikidata.org/wiki/Q5006090",
            },
          ],
        },
        {
          key: "ulan",
          terms: [
            {
              uri: "http://vocab.getty.edu/ulan/500069009",
              id: "500069009",
              label: null,
              href: "https://vocab.getty.edu/page/ulan/500069009",
            },
          ],
        },
        ...base.rows,
      ],
    } as typeof base);
    expect(screen.getByRole("link", { name: "Q5006090" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "500069009" })).toBeInTheDocument();
    expect(screen.queryByText("AAT Q5006090")).toBeNull();
    expect(screen.queryByText("AAT 500069009")).toBeNull();
  });

  it("lists each standard with what it is and a summary, and IIIF with its viewer link", async () => {
    await renderSection(workStandards());
    for (const name of ["Linked Art", "IIIF", "LIDO", "PREMIS"])
      expect(
        screen.getByRole("heading", { level: 4, name })
      ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Describes a visual work, with 2 classifications and one identifier."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Shows one image, with \d+ catalogue fields\.$/u)
    ).toBeInTheDocument();
    const viewer = screen.getByRole("link", {
      name: "Open in a IIIF viewer (opens in a new tab)",
    });
    const manifest = `${museumSiteOrigin()}${WORK_HREF}/manifest.json`;
    expect(viewer).toHaveAttribute(
      "href",
      `https://theseusviewer.org/?iiif-content=${encodeURIComponent(manifest)}`
    );
    expect(viewer).toHaveAttribute("target", "_blank");
    expect(
      screen.getByRole("link", { name: "IIIF manifest (opens in a new tab)" })
    ).toHaveAttribute("href", manifest);
  });

  it("leaves IIIF and PREMIS out for a work without images", async () => {
    await renderSection(workStandards(false));
    expect(
      screen.getByRole("heading", { level: 4, name: "LIDO" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "IIIF" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "PREMIS" })).toBeNull();
    expect(screen.queryByText("Open in a IIIF viewer")).toBeNull();
  });

  it("omits the authorities part when the records give none", async () => {
    await renderSection({ rows: [], date: null, input: artistInput() });
    expect(
      screen.queryByRole("heading", { name: "Authorities and classifications" })
    ).toBeNull();
    expect(
      screen.getByRole("heading", { level: 4, name: "Linked Art" })
    ).toBeInTheDocument();
  });

  it("renders nothing without records", () => {
    const { container } = render(<StandardsSection standards={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("writes the document in the browser when it is opened, with Copy and Download", async () => {
    const writeText = jest.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await renderSection(workStandards());
    const button = screen.getByRole("button", {
      name: "Show the Linked Art document",
    });
    expect(button).toHaveAttribute("aria-expanded", "false");
    // Who keeps the standard is said in the open row, not in the closed list.
    const keeper = /^A shared model for describing art as linked data/u;
    expect(screen.queryByText(keeper)).toBeNull();
    await act(async () => {
      fireEvent.click(button);
    });
    expect(
      await screen.findByRole("button", {
        name: "Hide the Linked Art document",
      })
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(keeper)).toBeInTheDocument();
    const code = screen.getByRole("region", {
      name: "Text of the Linked Art document",
    });
    expect(code).toHaveAttribute("tabindex", "0");
    const written = JSON.parse(code.textContent ?? "");
    expect(written.type).toBe("VisualItem");
    // The document names the work by its page, which exists.
    expect(written.id).toBe(`${museumSiteOrigin()}${WORK_HREF}`);
    const panel = code.parentElement as HTMLElement;
    await act(async () => {
      fireEvent.click(
        within(panel).getByRole("button", {
          name: "Copy the Linked Art document",
        })
      );
    });
    expect(writeText).toHaveBeenCalledWith(code.textContent);
    expect(
      screen.getByText("The Linked Art document is on the clipboard.")
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole("button", {
        name: "Download the Linked Art document as 6529NM-W-0901.linked-art.json",
      })
    ).toBeInTheDocument();
  });

  it("says the document could not be written when loading the exporter rejects, and tries again on the next open", async () => {
    let fail: (error: Error) => void = () => undefined;
    browserExport.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      })
    );
    await renderSection(workStandards());
    const button = screen.getByRole("button", {
      name: "Show the Linked Art document",
    });
    await act(async () => {
      fireEvent.click(button);
    });
    // Working: marked busy, still closed, and a second press does nothing.
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAttribute("aria-expanded", "false");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(browserExport).toHaveBeenCalledTimes(1);

    await act(async () => {
      fail(new Error("Loading chunk failed"));
    });
    expect(button).toHaveAttribute("aria-busy", "false");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(
        "The Linked Art document could not be written in this browser."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Text of the Linked Art document" })
    ).toBeNull();

    await act(async () => {
      fireEvent.click(button);
    });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(
      await screen.findByRole("region", {
        name: "Text of the Linked Art document",
      })
    ).toBeInTheDocument();
    expect(screen.queryByText(/could not be written/u)).toBeNull();
    expect(browserExport).toHaveBeenCalledTimes(2);
  });
});

describe("readableEdtf", () => {
  it.each([
    ["2021", "2021"],
    ["1952~", "c. 1952"],
    ["1952?", "probably 1952"],
    ["1952%", "probably c. 1952"],
    ["2021-03", "March 2021"],
    ["1985-04-12", "April 12, 1985"],
    ["195X", "1950s"],
    ["2019/2021", "2019–2021"],
    ["2019/..", "2019 or later"],
    ["../2021", "2021 or earlier"],
  ])("reads %s as %s", (edtf, text) => {
    expect(readableEdtf(edtf)).toBe(text);
  });

  it.each(["2021-21", "19XX", "2021-02-30", "-0500", "nonsense"])(
    "leaves %s as stored",
    (edtf) => {
      expect(readableEdtf(edtf)).toBeNull();
    }
  );
});
