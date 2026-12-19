import { t } from "@/i18n/messages";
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
    expect(groups.label).toBe(t(locale, "allowlist.exclusion.groups.label"));
    expect(groups.placeholder).toBe(
      t(locale, "allowlist.exclusion.groups.placeholder")
    );
    expect(groups.allSelectedTitle).toBe(
      t(locale, "allowlist.exclusion.groups.all")
    );
    expect(groups.formatSelectedTitle(1)).toBe(
      t(locale, "allowlist.exclusion.groups.one", { count: "1" })
    );
    expect(groups.formatSelectedTitle(12345)).toBe(
      t(locale, "allowlist.exclusion.groups.other", { count })
    );
    expect(snapshots.label).toBe(
      t(locale, "allowlist.exclusion.snapshots.label")
    );
    expect(snapshots.placeholder).toBe(
      t(locale, "allowlist.exclusion.snapshots.placeholder")
    );
    expect(snapshots.allSelectedTitle).toBe(
      t(locale, "allowlist.exclusion.snapshots.all")
    );
    expect(snapshots.formatSelectedTitle(1)).toBe(
      t(locale, "allowlist.exclusion.snapshots.one", { count: "1" })
    );
    expect(snapshots.formatSelectedTitle(12345)).toBe(
      t(locale, "allowlist.exclusion.snapshots.other", { count })
    );
  }
);
