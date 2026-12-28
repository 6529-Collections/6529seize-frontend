import { DndContext } from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { fireEvent, render, screen } from "@testing-library/react";
import { SortableCurationTabOption } from "@/components/brain/my-stream/SortableCurationTabOption";
import { useHorizontalTabs } from "@/components/common/useHorizontalTabs";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { t } from "@/i18n/messages";

const option = {
  key: "curation:art",
  panelId: "my-stream-wave-tabpanel-curation-art",
  label: "Art",
};

function CurationTab({
  pending,
  onSelect,
}: {
  readonly pending: boolean;
  readonly onSelect: (key: string) => void;
}) {
  const tabProps = useHorizontalTabs([option], option.key);
  return (
    <RouteLanguageContext.Provider value="de-DE">
      <DndContext>
        <SortableContext items={[option.key]}>
          <div role="tablist">
            <SortableCurationTabOption
              activeKey={option.key}
              option={option}
              tabProps={tabProps}
              isSortingDisabled={pending}
              onSelect={onSelect}
            />
          </div>
        </SortableContext>
      </DndContext>
    </RouteLanguageContext.Provider>
  );
}

it("localizes the drag handle and keeps tab selection available during reordering", () => {
  const onSelect = jest.fn();
  const { rerender } = render(
    <CurationTab pending={false} onSelect={onSelect} />
  );
  const label = t("de-DE", "waves.streamControls.dragCurationTab", {
    label: option.label,
  });
  expect(label).toContain("Art");
  expect(label).not.toBe("Drag Art curation tab");
  const handle = screen.getByRole("button", { name: label });
  expect(handle).toBeEnabled();
  expect(handle).toHaveAttribute(
    "data-tooltip-content",
    t("de-DE", "waves.streamControls.reorder.dragTooltip")
  );
  expect(handle).toHaveAttribute(
    "data-tooltip-id",
    "curation:art-reorder-tooltip"
  );

  rerender(<CurationTab pending onSelect={onSelect} />);
  expect(screen.getByRole("button", { name: label })).toBeDisabled();
  const tab = screen.getByRole("tab", { name: option.label });
  expect(tab).toHaveAttribute("aria-selected", "true");
  expect(tab).toHaveAttribute("aria-controls", option.panelId);
  fireEvent.click(tab);
  expect(onSelect).toHaveBeenCalledWith(option.key);
});
