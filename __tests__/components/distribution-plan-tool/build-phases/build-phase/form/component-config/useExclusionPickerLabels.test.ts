import { renderHook } from "@testing-library/react";
import { useExclusionPickerLabels } from "@/components/distribution-plan-tool/build-phases/build-phase/form/component-config/useExclusionPickerLabels";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

jest.mock("@/hooks/useBrowserLocale");

it.each(["en-US", "en-GB", "fr-FR", "es-ES", "de-DE"] as const)(
  "formats the full exclusion messages with the %s number format",
  (locale) => {
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    const { result } = renderHook(() => ({
      groups: useExclusionPickerLabels("groups"),
      snapshots: useExclusionPickerLabels("snapshots"),
    }));
    const count = new Intl.NumberFormat(locale).format(12345);
    const { groups, snapshots } = result.current;
    expect(groups.label).toBe("Select Groups To Exclude");
    expect(groups.placeholder).toBe("No groups excluded");
    expect(groups.allSelectedTitle).toBe("All Groups Excluded");
    expect(groups.formatSelectedTitle(1)).toBe("1 Group Excluded");
    expect(groups.formatSelectedTitle(12345)).toBe(`${count} Groups Excluded`);
    expect(snapshots.label).toBe("Select Snapshots To Exclude");
    expect(snapshots.placeholder).toBe("No snapshots excluded");
    expect(snapshots.allSelectedTitle).toBe("All Snapshots Excluded");
    expect(snapshots.formatSelectedTitle(1)).toBe("1 Snapshot Excluded");
    expect(snapshots.formatSelectedTitle(12345)).toBe(
      `${count} Snapshots Excluded`
    );
  }
);
