import { fireEvent, render, screen } from "@testing-library/react";
import { JoinedWavesListRecovery } from "@/components/brain/left-sidebar/waves/JoinedWavesListRecovery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { loadLocaleMessages } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

beforeEach(() => {
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
});

it("offers manual pagination and disables it during a request", () => {
  const onLoadMore = jest.fn();
  const props = {
    hasError: false,
    hasNextPage: true,
    isFetching: false,
    onLoadMore,
    onRetry: jest.fn(),
  };
  const { rerender } = render(<JoinedWavesListRecovery {...props} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Load more joined waves" })
  );
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  rerender(<JoinedWavesListRecovery {...props} isFetching />);
  expect(screen.getByRole("button")).toBeDisabled();
  expect(screen.getByRole("button")).toHaveAttribute("aria-busy", "true");
});

it("announces an incomplete list and retries without replacing its existing rows", () => {
  const retry = jest.fn();
  render(
    <JoinedWavesListRecovery
      hasError
      hasNextPage={false}
      isFetching={false}
      onLoadMore={jest.fn()}
      onRetry={retry}
    />
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "Some joined waves could not be loaded."
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Retry loading joined waves" })
  );
  expect(retry).toHaveBeenCalledTimes(1);
});

for (const [collection, label] of [
  ["joined", "Beigetretene Waves erneut laden"],
  ["all", "Alle Waves erneut laden"],
] as const) {
  it(`matches the visible German retry and accessible name for ${collection}`, async () => {
    await loadLocaleMessages("de-DE");
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    const props = {
      collection,
      hasError: true,
      hasNextPage: true,
      isFetching: false,
      onLoadMore: jest.fn(),
      onRetry: jest.fn(),
    };
    const { rerender } = render(<JoinedWavesListRecovery {...props} />);
    const retry = screen.getByRole("button", { name: label });
    expect(retry).toHaveTextContent(label);
    expect(retry).toHaveClass("!tw-whitespace-normal", "!tw-h-auto");
    fireEvent.click(retry);
    expect(props.onRetry).toHaveBeenCalledTimes(1);
    expect(props.onLoadMore).not.toHaveBeenCalled();

    rerender(<JoinedWavesListRecovery {...props} isFetching />);
    expect(screen.getByRole("button", { name: label })).toBe(retry);
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
}
