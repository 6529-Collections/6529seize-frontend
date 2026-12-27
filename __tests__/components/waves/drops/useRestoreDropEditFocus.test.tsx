import { useRestoreDropEditFocus } from "@/components/waves/drops/useRestoreDropEditFocus";
import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";

function EditRow({ error }: { readonly error: Error | null }) {
  const row = useRef<HTMLDivElement>(null);
  useRestoreDropEditFocus(row, error);
  return (
    <div ref={row}>
      <div data-editor-mode="edit">
        <div
          role="textbox"
          aria-label="Edit message"
          contentEditable={false}
          tabIndex={-1}
        />
        <button type="button">Save</button>
      </div>
      <button type="button">Other action</button>
    </div>
  );
}

function renderEdit() {
  const { rerender } = render(<EditRow error={null} />);
  const textbox = screen.getByRole("textbox");
  // jsdom does not derive isContentEditable from the DOM attribute.
  Object.defineProperty(textbox, "isContentEditable", {
    get: () => textbox.getAttribute("contenteditable") === "true",
  });
  screen.getByRole("button", { name: "Save" }).focus();
  const fail = () => rerender(<EditRow error={new Error("Save failed")} />);
  const unlock = () => textbox.setAttribute("contenteditable", "true");
  return { textbox, fail, unlock };
}

describe("useRestoreDropEditFocus", () => {
  it("restores focus immediately when a fast failure leaves the editor editable", () => {
    const { textbox, fail, unlock } = renderEdit();
    unlock();
    fail();
    expect(textbox).toHaveFocus();
  });

  it("waits for Lexical to unlock the editor after a failed save", async () => {
    const { textbox, fail, unlock } = renderEdit();
    fail();
    expect(textbox).not.toHaveFocus();
    await act(async () => unlock());
    expect(textbox).toHaveFocus();
  });

  it("leaves focus on another control chosen before the editor unlocks", async () => {
    const { fail, unlock } = renderEdit();
    fail();
    const other = screen.getByRole("button", { name: "Other action" });
    other.focus();
    await act(async () => unlock());
    expect(other).toHaveFocus();
  });
});
