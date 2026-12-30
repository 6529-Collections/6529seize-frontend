import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DeferredLanguageSelector from "@/components/i18n/DeferredLanguageSelector";
import * as realSelector from "@/components/i18n/LanguageSelector";
import * as menu from "@/components/i18n/loadLanguageSelector";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { t } from "@/i18n/messages";

// The browser suite covers the dynamic import in a production build. Control
// its resolution here so the real listbox also runs in Jest's CommonJS VM.
beforeEach(() => {
  jest.spyOn(menu, "loadLanguageSelector").mockResolvedValue(realSelector);
});

afterEach(() => {
  jest.restoreAllMocks();
  act(() => setLanguagePreference(null));
});

it("keeps the first trigger available and retries a failed menu import", async () => {
  const user = userEvent.setup();
  // Reject only the first request. The retry must load the real listbox.
  const load = jest
    .mocked(menu.loadLanguageSelector)
    .mockRejectedValueOnce(new Error("Menu unavailable"));
  render(<DeferredLanguageSelector compact />);
  const button = screen.getByRole("button", {
    name: "Language English (US) Beta",
  });
  expect(button).toBeEnabled();
  expect(load).not.toHaveBeenCalled();

  await user.click(button);
  await waitFor(() =>
    expect(button).toHaveAccessibleDescription(t("en-US", "common.retry"))
  );
  expect(button).toHaveFocus();
  expect(load).toHaveBeenCalledTimes(1);
  await user.click(button);
  expect(await screen.findByRole("listbox")).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.getByRole("button")).toHaveFocus());
  expect(screen.getByRole("button")).toHaveAccessibleDescription(
    t("en-US", "languageSelector.automatic")
  );
});

it("opens on the first keyboard activation and keeps focus after selection", async () => {
  const user = userEvent.setup();
  render(<DeferredLanguageSelector />);
  await user.tab();
  await user.keyboard("{Enter}");
  const french = await screen.findByRole("option", { name: "Français" });
  await user.click(french);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Français/ })).toHaveFocus()
  );
});

it("cancels pending activation on Escape without dismissing the drawer", async () => {
  const onKeyDown = jest.fn();
  render(
    <div onKeyDown={onKeyDown}>
      <DeferredLanguageSelector />
    </div>
  );
  const button = screen.getByRole("button");
  await act(async () => {
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: "Escape" });
  });
  expect(button).toHaveFocus();
  expect(onKeyDown).not.toHaveBeenCalled();
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("does not steal focus after leaving during the first open", async () => {
  render(
    <>
      <DeferredLanguageSelector />
      <button type="button">Next</button>
    </>
  );
  const button = screen.getByRole("button", { name: /Language/ });
  const next = screen.getByRole("button", { name: "Next" });
  await act(async () => {
    fireEvent.keyDown(button, { key: "ArrowDown" });
    next.focus();
  });
  expect(next).toHaveFocus();
  expect(screen.queryByRole("listbox")).toBeNull();
});
