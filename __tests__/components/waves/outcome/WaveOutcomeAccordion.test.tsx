import { act, fireEvent, render, screen } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { WaveOutcomeAccordion } from "@/components/waves/outcome/WaveOutcomeAccordion";

it("keeps the outcome expanded and the pool and remaining winner count in the selected locale", () => {
  const fetchNextPage = jest.fn();
  const view = render(
    <WaveOutcomeAccordion
      title="Rep"
      icon={null}
      iconClassName=""
      itemKeyPrefix="rep"
      renderItem={(item) => item.description}
      pool={{ amount: 12345, className: "" }}
      distribution={{
        items: [{ index: 1, description: "Original prize" }],
        totalCount: 12346,
        hasNextPage: true,
        fetchNextPage,
        isFetchingNextPage: false,
        isLoading: false,
        isError: false,
      }}
    />
  );
  try {
    const trigger = screen.getByRole("button", { expanded: false });
    expect(trigger).toHaveTextContent("12,346 winners");
    const panel = document.getElementById(
      trigger.getAttribute("aria-controls") ?? ""
    );
    expect(panel).toHaveAttribute("inert");
    fireEvent.click(trigger);
    expect(panel).not.toHaveAttribute("inert");
    expect(screen.getByText("View 12,345 more")).toBeInTheDocument();
    act(() => saveLanguagePreference("de-DE"));
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveTextContent("12.345");
    expect(screen.getByText("Original prize")).toBeInTheDocument();
    const more = t("de-DE", "waveResultsPanel.viewMoreCount.other", {
      count: "12.345",
    });
    fireEvent.click(screen.getByRole("button", { name: more }));
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    saveLanguagePreference(null);
  }
});
