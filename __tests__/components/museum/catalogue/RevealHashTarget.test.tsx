import { render } from "@testing-library/react";
import { RevealHashTarget } from "@/components/museum/catalogue/RevealHashTarget";

function notes(): void {
  const root = document.createElement("div");
  root.innerHTML = `
    <details id="outer"><summary>Notes</summary>
      <details id="inner"><summary>Sources</summary>
        <p id="fn-1">First note</p>
      </details>
    </details>
    <p id="plain">Outside</p>`;
  document.body.appendChild(root);
}

const isOpen = (id: string) =>
  (document.getElementById(id) as HTMLDetailsElement).open;

describe("RevealHashTarget", () => {
  const scroll = jest.fn();

  beforeEach(() => {
    scroll.mockClear();
    Element.prototype.scrollIntoView = scroll;
    notes();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    globalThis.history.replaceState(null, "", "/");
  });

  it("opens every closed section around the note the page opens at", () => {
    globalThis.history.replaceState(null, "", "#fn-1");
    render(<RevealHashTarget />);
    expect(isOpen("outer")).toBe(true);
    expect(isOpen("inner")).toBe(true);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("opens the sections when the address changes to a note", () => {
    render(<RevealHashTarget />);
    expect(isOpen("outer")).toBe(false);
    globalThis.history.replaceState(null, "", "#fn-1");
    globalThis.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(isOpen("inner")).toBe(true);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone for targets outside a closed section", () => {
    globalThis.history.replaceState(null, "", "#plain");
    render(<RevealHashTarget />);
    globalThis.history.replaceState(null, "", "#missing");
    globalThis.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(isOpen("outer")).toBe(false);
    expect(scroll).not.toHaveBeenCalled();
  });
});
