import { render, screen } from "@testing-library/react";
import { LiveWork } from "@/components/museum/catalogue/LiveWork";
import { SQUIGGLE_HOW_TO } from "@/__tests__/fixtures/museum-live-view";

const SRC = "https://generator.artblocks.io/1/0x059edd72cd353df5106d2b9cc5ab83a52287ac3a/6529";
const caption = "Snowfro, Chromie Squiggle #6529, 2021";

describe("LiveWork", () => {
  it("sets the record's how-to line under the controls and reads it with the frame", () => {
    const { container } = render(
      <LiveWork
        src={SRC}
        caption={caption}
        aspectRatio={1.5}
        instructions={SQUIGGLE_HOW_TO}
      />
    );
    const frame = container.querySelector("iframe");
    const line = screen.getByText(SQUIGGLE_HOW_TO);
    expect(frame?.getAttribute("aria-describedby")).toBe(line.id);
    // The work comes first; the line follows the Full screen control.
    const controls = screen.getByRole("button", { name: "Full screen" });
    expect(
      frame?.compareDocumentPosition(line) ?? 0
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(controls.compareDocumentPosition(line)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("adds nothing for a work whose record gives no how-to line", () => {
    const { container } = render(<LiveWork src={SRC} caption={caption} />);
    expect(container.querySelector("iframe")?.hasAttribute("aria-describedby")).toBe(false);
    expect(container.querySelector("figcaption")?.textContent).not.toContain(
      "Click"
    );
  });
});
