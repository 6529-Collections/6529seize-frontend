import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import UserPageHeaderEditProfileDesktop from "@/components/user/user-page-header/UserPageHeaderEditProfileDesktop";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages } from "@/i18n/messages";

const mockLoad = jest.fn();

jest.mock("@/components/user/user-page-header/ProfileEditorDialog", () => {
  mockLoad();
  return {
    __esModule: true,
    default: ({ onClose }: { onClose: () => void }) => (
      <button type="button" onClick={onClose}>
        Mock close
      </button>
    ),
  };
});

it("updates the edit trigger in place before opening the editor", async () => {
  await loadLocaleMessages("es-ES");
  render(
    <UserPageHeaderEditProfileDesktop
      profile={{ id: "owner" } as ApiIdentity}
      statement={null}
      defaultBanner1="#000000"
      defaultBanner2="#ffffff"
    />
  );
  const trigger = screen.getByRole("button", { name: "Edit profile" });
  trigger.focus();
  try {
    act(() => setLanguagePreference("es-ES"));
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent("Editar");
    expect(trigger).toHaveAccessibleName("Editar perfil");
    expect(trigger).toHaveAttribute("title", "Editar perfil");
    expect(mockLoad).not.toHaveBeenCalled();
  } finally {
    act(() => setLanguagePreference(null));
  }
  expect(trigger).toHaveAccessibleName("Edit profile");
});

it("keeps Edit usable on a failed load, discards late opens and restores focus", async () => {
  mockLoad.mockImplementationOnce(() => {
    throw new Error("Unavailable chunk");
  });
  render(
    <UserPageHeaderEditProfileDesktop
      profile={{ id: "owner" } as ApiIdentity}
      statement={null}
      defaultBanner1="#000000"
      defaultBanner2="#ffffff"
    />
  );
  const trigger = screen.getByRole("button", { name: "Edit profile" });
  expect(mockLoad).not.toHaveBeenCalled();
  trigger.focus();
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute("aria-busy", "true");
  expect(trigger).toHaveFocus();
  expect(screen.getByRole("status")).toHaveTextContent("Opening the editor");
  fireEvent.click(trigger);
  expect(await screen.findByText(/editor didn't load/)).toBeVisible();
  expect(mockLoad).toHaveBeenCalledTimes(1);
  expect(trigger).toHaveFocus();

  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: "Escape" });
  await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
  expect(screen.queryByText("Mock close")).toBeNull();

  await act(async () => {
    fireEvent.click(trigger);
    fireEvent.blur(trigger);
  });
  expect(screen.queryByText("Mock close")).toBeNull();

  fireEvent.click(trigger);
  const close = await screen.findByRole("button", { name: "Mock close" });
  close.focus();
  fireEvent.click(close);
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(screen.queryByText("Mock close")).toBeNull();
});
