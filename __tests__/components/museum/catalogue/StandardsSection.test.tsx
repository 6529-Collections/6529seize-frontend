import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readableEdtf } from "@/components/museum/catalogue/standards/standardsText";
import {
  StandardsSection,
  StandardsSectionBody,
} from "@/components/museum/catalogue/standards/StandardsSection";
import { museumSiteOrigin } from "@/lib/museum/catalogue/siteOrigin";
import {
  artistInput,
  WORK_HREF,
  workStandards,
} from "@/__tests__/lib/museum/catalogue/standardsFixture";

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
    await act(async () => {
      fireEvent.click(button);
    });
    expect(
      await screen.findByRole("button", {
        name: "Hide the Linked Art document",
      })
    ).toHaveAttribute("aria-expanded", "true");
    const code = screen.getByRole("region", {
      name: "Text of the Linked Art document",
    });
    expect(code).toHaveAttribute("tabindex", "0");
    expect(JSON.parse(code.textContent ?? "").type).toBe("VisualItem");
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
