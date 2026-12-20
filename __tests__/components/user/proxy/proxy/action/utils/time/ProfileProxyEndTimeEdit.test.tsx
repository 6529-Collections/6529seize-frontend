import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProfileProxyEndTimeEdit from "@/components/user/proxy/proxy/action/utils/time/ProfileProxyEndTimeEdit";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation } from "@tanstack/react-query";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";

jest.mock("@tanstack/react-query");

jest.mock(
  "@/components/user/proxy/proxy/create-action/config/ProxyCreateActionConfigEndTimeSwitch",
  () => ({
    __esModule: true,
    default: ({ isActive, setIsActive }: any) => (
      <button onClick={() => setIsActive(!isActive)}>toggle</button>
    ),
  })
);

jest.mock("@/components/utils/time/CommonTimeSelect", () => ({
  __esModule: true,
  default: ({
    onValueChange,
    expiryMillis,
  }: {
    readonly onValueChange: (amount: number) => void;
    readonly expiryMillis: number;
  }) => (
    <>
      <button onClick={() => onValueChange(1)}>time</button>
      <output>{expiryMillis}</output>
    </>
  ),
}));

describe("ProfileProxyEndTimeEdit", () => {
  const mutateAsync = jest.fn().mockResolvedValue(undefined);
  (useMutation as jest.Mock).mockReturnValue({ mutateAsync });

  const auth = {
    requestAuth: jest.fn().mockResolvedValue({ success: true }),
    setToast: jest.fn(),
  };
  const qctx = { onProfileProxyModify: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function renderEditor(endTime: number | null) {
    render(
      <AuthContext.Provider value={auth as any}>
        <ReactQueryWrapperContext.Provider value={qctx as any}>
          <ProfileProxyEndTimeEdit
            profileProxy={
              {
                id: "1",
                granted_to: { handle: "g" },
                created_by: { handle: "c" },
              } as any
            }
            profileProxyAction={
              {
                id: "a",
                action_type: ApiProfileProxyActionType.AllocateRep,
                end_time: endTime,
              } as any
            }
            setViewMode={jest.fn()}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );
  }

  it("keeps the exact deadline until the grantor edits it", async () => {
    const endTime = Date.now() + 8_123_456;
    renderEditor(endTime);
    const update = screen.getByText("Update");
    expect(screen.getByRole("status")).toHaveTextContent(String(endTime));
    expect(update).toBeDisabled();
    await userEvent.click(screen.getByText("toggle"));
    expect(update).toBeEnabled();
    await userEvent.click(screen.getByText("toggle"));
    expect(screen.getByRole("status")).toHaveTextContent(String(endTime));
    expect(update).toBeDisabled();
    await userEvent.click(update);
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("submits the new deadline shown in the preview", async () => {
    renderEditor(Date.now() + 2000);
    const start = Date.now();
    await userEvent.click(screen.getByText("time"));
    const expiry = Number(screen.getByRole("status").textContent);
    expect(expiry).toBeGreaterThanOrEqual(start + 3_600_000);
    expect(expiry).toBeLessThanOrEqual(Date.now() + 3_600_000);
    await userEvent.click(screen.getByText("Update"));
    expect(auth.requestAuth).toHaveBeenCalled();
    expect(mutateAsync).toHaveBeenCalledWith({ end_time: expiry });
  });

  it("requires a future time when adding a deadline", async () => {
    renderEditor(null);
    const update = screen.getByText("Update");
    expect(update).toBeDisabled();
    await userEvent.click(screen.getByText("toggle"));
    expect(update).toBeDisabled();
    await userEvent.click(screen.getByText("time"));
    expect(update).toBeEnabled();
  });

  it("submits null when the grantor removes the deadline", async () => {
    renderEditor(Date.now() + 8_123_456);
    await userEvent.click(screen.getByText("toggle"));
    await userEvent.click(screen.getByText("Update"));
    expect(mutateAsync).toHaveBeenCalledWith({ end_time: null });
  });
});
