import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import ProfileProxyCreditEdit from "@/components/user/proxy/proxy/action/utils/credit/ProfileProxyCreditEdit";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation } from "@tanstack/react-query";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";

jest.mock("@tanstack/react-query", () => ({
  useMutation: jest.fn(),
}));

function renderCreditEditor() {
  const setToast = jest.fn();
  const setViewMode = jest.fn();
  const auth = {
    requestAuth: jest.fn(async () => ({ success: true })),
    setToast,
  } as any;
  const ctx = { onProfileProxyModify: jest.fn() } as any;

  render(
    <AuthContext.Provider value={auth}>
      <ReactQueryWrapperContext.Provider value={ctx}>
        <ProfileProxyCreditEdit
          profileProxy={
            {
              id: "1",
              granted_to: { handle: "g" },
              created_by: { handle: "c" },
            } as any
          }
          profileProxyAction={
            {
              id: "2",
              action_type: ApiProfileProxyActionType.AllocateRep,
              credit_amount: 1,
            } as any
          }
          setViewMode={setViewMode}
        />
      </ReactQueryWrapperContext.Provider>
    </AuthContext.Provider>
  );

  return { setToast, setViewMode };
}

test("submits updated credit", async () => {
  const mutateAsync = jest.fn().mockResolvedValue({});
  (useMutation as jest.Mock).mockReturnValue({ mutateAsync });
  renderCreditEditor();
  const input = screen.getByPlaceholderText("Credit Amount");
  await userEvent.clear(input);
  await userEvent.type(input, "5");
  await userEvent.click(screen.getByText("Update"));
  expect(mutateAsync).toHaveBeenCalledWith({ credit_amount: 5 });
});

test("keeps a draft across a language change and localizes the failure and retry", async () => {
  const user = userEvent.setup();
  await loadLocaleMessages("es-ES");
  const failure = new Error("Credit exceeds the remaining balance.");
  const submit = jest.fn().mockRejectedValueOnce(failure).mockResolvedValue({});
  (useMutation as jest.Mock).mockImplementation(
    ({
      onError,
      onSuccess,
    }: {
      onError: (error: unknown) => void;
      onSuccess: () => void;
    }) => ({
      mutateAsync: async (body: unknown) => {
        try {
          await submit(body);
        } catch (error) {
          onError(error);
          return;
        }
        onSuccess();
      },
    })
  );
  const { setToast, setViewMode } = renderCreditEditor();
  const input = screen.getByPlaceholderText("Credit Amount");
  await user.clear(input);
  await user.type(input, "8");
  try {
    act(() => setLanguagePreference("es-ES"));
    expect(screen.getByPlaceholderText("Cantidad de crédito")).toBe(input);
    const update = screen.getByRole("button", { name: "Actualizar" });
    await user.click(update);
    const title = t("es-ES", "profileProxy.updateCreditFailed");
    expect(title).not.toBe("Couldn't update the action credit.");
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      title,
      description: "Inténtalo de nuevo.",
      details: getToastErrorDetails(failure),
    });
    expect(setViewMode).not.toHaveBeenCalled();
    await user.click(update);
    expect(submit).toHaveBeenNthCalledWith(1, { credit_amount: 8 });
    expect(submit).toHaveBeenNthCalledWith(2, { credit_amount: 8 });
    const message = t("es-ES", "profileProxy.creditUpdated");
    expect(message).not.toBe("Action credit updated.");
    expect(setToast).toHaveBeenLastCalledWith({ type: "success", message });
    expect(setViewMode).toHaveBeenCalledTimes(1);
  } finally {
    act(() => setLanguagePreference(null));
  }
});
