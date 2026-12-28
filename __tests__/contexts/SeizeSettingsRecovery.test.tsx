import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import PhoneWaveTabs, {
  WaveSectionsOpenProvider,
} from "@/components/brain/my-stream/tabs/PhoneWaveTabs";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import {
  SeizeSettingsProvider,
  useSeizeSettings,
} from "@/contexts/SeizeSettingsContext";
import { SeizeSettingsMode } from "@/types/enums";

jest.mock("@/services/6529api", () => ({ fetchUrl: jest.fn() }));
const { fetchUrl } = jest.requireMock("@/services/6529api");

beforeEach(() => {
  fetchUrl.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

function Sections() {
  const { loadError, isMemesWave, seizeSettings } = useSeizeSettings();
  const tabs = [{ key: "chat", label: "Chat", onSelect: jest.fn() }];
  if (isMemesWave(seizeSettings.memes_wave_id)) {
    tabs.push({ key: "faq", label: "FAQ", onSelect: jest.fn() });
  }
  return (
    <>
      <p>{loadError?.message}</p>
      <WaveSectionsOpenProvider>
        <PhoneWaveTabs
          key={tabs.length}
          tabs={tabs}
          primaryKeys={["chat"]}
          activeKey="chat"
        />
      </WaveSectionsOpenProvider>
    </>
  );
}

test("keeps the first failure visible until a manual retry restores sections", async () => {
  let finish!: (settings: { memes_wave_id: string }) => void;
  fetchUrl.mockRejectedValueOnce(new Error("HTTP error! status: 503"));
  fetchUrl.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  render(
    <SeizeSettingsProvider>
      <Sections />
    </SeizeSettingsProvider>
  );

  const retry = await screen.findByRole("button", {
    name: "Wave sections Retry",
  });
  expect(retry).toHaveTextContent("Wave sections");
  expect(screen.queryByRole("button", { name: "FAQ" })).toBeNull();
  expect(fetchUrl).toHaveBeenCalledTimes(1);
  act(() => retry.focus());
  await userEvent.keyboard("{Enter}");
  fireEvent.click(retry);
  expect(retry).toHaveAttribute("aria-busy", "true");
  expect(screen.getByText("HTTP error! status: 503")).toBeVisible();
  expect(fetchUrl).toHaveBeenCalledTimes(2);

  await act(async () => finish({ memes_wave_id: "main-stage" }));
  expect(screen.getByRole("button", { name: "FAQ" })).toBeVisible();
  expect(screen.queryByText("HTTP error! status: 503")).toBeNull();
  expect(retry).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Chat" })).toHaveFocus();
});

test("leaves focus alone when the user has moved past Retry", async () => {
  let finish!: (settings: { memes_wave_id: string }) => void;
  fetchUrl.mockRejectedValueOnce(new Error("HTTP error! status: 503"));
  fetchUrl.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  render(
    <SeizeSettingsProvider>
      <Sections />
      <button type="button">Outside</button>
    </SeizeSettingsProvider>
  );

  const retry = await screen.findByRole("button", {
    name: "Wave sections Retry",
  });
  act(() => retry.focus());
  fireEvent.click(retry);
  const outside = screen.getByRole("button", { name: "Outside" });
  act(() => outside.focus());
  await act(async () => finish({ memes_wave_id: "main-stage" }));
  expect(screen.getByRole("button", { name: "FAQ" })).toBeVisible();
  expect(outside).toHaveFocus();
});

test("isolates the mixed-direction Wave sections label from the action", async () => {
  await loadLocaleMessages("ar");
  act(() => saveLanguagePreference("ar"));
  try {
    fetchUrl.mockRejectedValueOnce(new Error("HTTP error! status: 503"));
    render(
      <SeizeSettingsProvider>
        <Sections />
      </SeizeSettingsProvider>
    );
    const action = await screen.findByText(t("ar", "common.retry"));
    const button = action.closest("button");
    const label = button?.querySelector("bdi");
    expect(label).toHaveTextContent(t("ar", "wave.navigation.waveSections"));
    expect(label).toBeVisible();
    expect(label).toHaveAttribute("dir", "auto");
    expect(action).toHaveAttribute("dir", "auto");
    expect(button).toContainElement(action);
  } finally {
    act(() => saveLanguagePreference(null));
  }
});

test.each([403, 429])("does not retry HTTP %i", async (status) => {
  const error = new Error(`HTTP error! status: ${status}`);
  fetchUrl.mockRejectedValueOnce(error);
  const { result } = renderHook(useSeizeSettings, {
    wrapper: SeizeSettingsProvider,
  });

  await waitFor(() => expect(result.current.loadError).toBe(error));
  expect(result.current.initialLoadRetry).toBeNull();
  expect(fetchUrl).toHaveBeenCalledTimes(1);
});

test("an explicit refresh supersedes a pending retry and still rejects", async () => {
  let finish!: (settings: { curation_wave_id: string }) => void;
  const denial = new Error("HTTP error! status: 403");
  fetchUrl.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  fetchUrl.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  fetchUrl.mockRejectedValueOnce(denial);
  const { result } = renderHook(useSeizeSettings, {
    wrapper: SeizeSettingsProvider,
  });

  await waitFor(() => expect(result.current.initialLoadRetry).not.toBeNull());
  const retry = result.current.initialLoadRetry!;
  act(() => retry.onRetry());
  await act(async () => {
    const refresh = result.current.loadSeizeSettings({ reset: true });
    await expect(refresh).rejects.toBe(denial);
  });
  await act(async () => finish({ curation_wave_id: "stale" }));
  act(() => retry.onRetry());

  expect(result.current.loadError).toBe(denial);
  expect(result.current.seizeSettings.curation_wave_id).toBeNull();
  expect(result.current.isLoaded).toBe(false);
  expect(result.current.initialLoadRetry).toBeNull();
  expect(fetchUrl).toHaveBeenCalledTimes(3);
});

test("a superseded refresh rejects without overwriting newer settings", async () => {
  let fail!: (error: Error) => void;
  fetchUrl.mockResolvedValueOnce({ announcements_wave_id: "first" });
  fetchUrl.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    })
  );
  fetchUrl.mockResolvedValueOnce({ announcements_wave_id: "newer" });
  const { result } = renderHook(useSeizeSettings, {
    wrapper: SeizeSettingsProvider,
  });

  await waitFor(() => expect(result.current.isLoaded).toBe(true));
  const failure = new Error("HTTP error! status: 503");
  await act(async () => {
    const refresh = result.current.loadSeizeSettings();
    await result.current.loadSeizeSettings();
    fail(failure);
    await expect(refresh).rejects.toBe(failure);
  });
  expect(result.current.seizeSettings.announcements_wave_id).toBe("newer");
  expect(result.current.isLoaded).toBe(true);
  expect(result.current.loadError).toBeNull();
  expect(result.current.initialLoadRetry).toBeNull();
});

test("an unmounted recovery action cannot start a request", async () => {
  fetchUrl.mockRejectedValue(new Error("HTTP error! status: 502"));
  const { result, unmount } = renderHook(useSeizeSettings, {
    wrapper: ({ children }) => (
      <StrictMode>
        <SeizeSettingsProvider>{children}</SeizeSettingsProvider>
      </StrictMode>
    ),
  });

  await waitFor(() => expect(result.current.initialLoadRetry).not.toBeNull());
  const retry = result.current.initialLoadRetry!;
  const initialCount = fetchUrl.mock.calls.length;
  unmount();
  retry.onRetry();
  expect(fetchUrl).toHaveBeenCalledTimes(initialCount);
});

test("switching to local mode retires a pending retry and the failure", async () => {
  let finish!: (settings: { memes_wave_id: string }) => void;
  fetchUrl.mockRejectedValueOnce(new Error("HTTP error! status: 503"));
  fetchUrl.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const view = render(
    <SeizeSettingsProvider>
      <Sections />
    </SeizeSettingsProvider>
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Wave sections Retry" })
  );
  view.rerender(
    <SeizeSettingsProvider mode={SeizeSettingsMode.LOCAL}>
      <Sections />
    </SeizeSettingsProvider>
  );
  await act(async () => finish({ memes_wave_id: "stale" }));

  expect(screen.queryByRole("button", { name: "FAQ" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Wave sections Retry" })
  ).toBeNull();
  expect(screen.queryByText("HTTP error! status: 503")).toBeNull();
  expect(fetchUrl).toHaveBeenCalledTimes(2);
});
