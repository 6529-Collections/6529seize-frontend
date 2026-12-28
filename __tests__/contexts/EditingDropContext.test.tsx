import {
  EditingDropProvider,
  useEditingDrop,
} from "@/contexts/EditingDropContext";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";

function EditingDropHarness() {
  const { editingDropId, setEditingDropId } = useEditingDrop();
  return (
    <div>
      <div data-testid="editing-drop-id">{editingDropId ?? "none"}</div>
      <button type="button" onClick={() => setEditingDropId("drop-1")}>
        edit
      </button>
      <button type="button" onClick={() => setEditingDropId(null)}>
        stop
      </button>
    </div>
  );
}

describe("EditingDropContext", () => {
  it("only closes the session that saved, even after reopening the same drop", () => {
    const { result } = renderHook(useEditingDrop, {
      wrapper: EditingDropProvider,
    });
    act(() => result.current.setEditingDropId("drop-1"));
    const finishFirst = result.current.finishEditingDrop;
    act(() => result.current.setEditingDropId("drop-2"));
    act(() => finishFirst());
    expect(result.current.editingDropId).toBe("drop-2");
    act(() => result.current.setEditingDropId("drop-1"));
    act(() => finishFirst());
    expect(result.current.editingDropId).toBe("drop-1");
    act(() => result.current.finishEditingDrop());
    expect(result.current.editingDropId).toBeNull();
  });

  it("starts with no editing drop", () => {
    render(
      <EditingDropProvider>
        <EditingDropHarness />
      </EditingDropProvider>
    );

    expect(screen.getByTestId("editing-drop-id")).toHaveTextContent("none");
  });

  it("sets and clears the editing drop id", () => {
    render(
      <EditingDropProvider>
        <EditingDropHarness />
      </EditingDropProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    expect(screen.getByTestId("editing-drop-id")).toHaveTextContent("drop-1");

    fireEvent.click(screen.getByRole("button", { name: "stop" }));
    expect(screen.getByTestId("editing-drop-id")).toHaveTextContent("none");
  });

  it("throws when used outside the provider", () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    expect(() => render(<EditingDropHarness />)).toThrow(
      "useEditingDrop must be used within an EditingDropProvider"
    );

    consoleError.mockRestore();
  });
});
