import LazyWaveGroupChangeDialog from "@/components/waves/specs/groups/group/edit/LazyWaveGroupChangeDialog";
import { WaveGroupType } from "@/components/waves/specs/groups/group/WaveGroup.types";
import { act, fireEvent, render, screen } from "@testing-library/react";

// One test, so the editor chunk is still unloaded when it starts.
let mockDialogLoads = 0;

jest.mock(
  "@/components/waves/specs/groups/group/edit/WaveGroupChangeDialog",
  () => {
    mockDialogLoads += 1;
    return {
      __esModule: true,
      default: ({
        accessLabel,
        embedded = false,
      }: {
        readonly accessLabel: string;
        readonly embedded?: boolean;
      }) => (
        <div
          role="dialog"
          aria-label={accessLabel}
          data-embedded={String(embedded)}
        />
      ),
    };
  }
);

const baseProps = {
  wave: { id: "wave-1" } as any,
  type: WaveGroupType.VIEW,
  currentGroup: null,
  defaultIncludedIdentity: null,
  accessLabel: "Visibility",
  onGroupChange: jest.fn(),
  onCreateGroup: jest.fn(),
};

describe("LazyWaveGroupChangeDialog", () => {
  it("loads the editor on first open and handles Escape only for a standalone editor while it loads", async () => {
    const onEmbeddedClose = jest.fn();
    const embedded = render(
      <LazyWaveGroupChangeDialog
        {...baseProps}
        embedded
        onClose={onEmbeddedClose}
      />
    );
    expect(mockDialogLoads).toBe(0);
    expect(screen.queryByRole("dialog")).toBeNull();

    // The sheet or page around an embedded editor owns Escape.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onEmbeddedClose).not.toHaveBeenCalled();
    embedded.unmount();

    const onClose = jest.fn();
    const standalone = render(
      <LazyWaveGroupChangeDialog {...baseProps} onClose={onClose} />
    );
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockDialogLoads).toBe(1);
    expect(screen.getByRole("dialog", { name: "Visibility" })).toHaveAttribute(
      "data-embedded",
      "false"
    );

    // Once it is up, the editor owns Escape again.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    standalone.unmount();

    // A cached editor renders in the same commit as the open.
    render(
      <LazyWaveGroupChangeDialog {...baseProps} embedded onClose={jest.fn()} />
    );
    expect(screen.getByRole("dialog", { name: "Visibility" })).toHaveAttribute(
      "data-embedded",
      "true"
    );
    expect(mockDialogLoads).toBe(1);
  });
});
