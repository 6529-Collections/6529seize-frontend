import { act, render, screen } from "@testing-library/react";
import DesktopConnectDialogGate from "@/components/desktop/DesktopConnectDialogGate";
import {
  closeDesktopConnectDialog,
  openDesktopConnectDialog,
} from "@/services/desktop/desktopConnectDialog";

const mockDialogModuleLoaded = jest.fn();
// A remount would drop the dialog's state, such as the reason a failed
// WalletConnect reopens it with.
const mockDialogMounted = jest.fn();

jest.mock("@/components/desktop/DesktopConnectDialog", () => {
  mockDialogModuleLoaded();
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  function MockDesktopConnectDialog() {
    useEffect(() => {
      mockDialogMounted();
    }, []);
    return <div data-testid="desktop-connect-dialog" />;
  }
  return { __esModule: true, default: MockDesktopConnectDialog };
});

jest.mock("@/services/desktop/browserConnectorSignIn", () => ({
  cancelBrowserConnectorSignIn: jest.fn(),
  getBrowserConnectorStatus: () => "idle",
  resetFinishedBrowserConnectorStatus: jest.fn(),
}));

const openDialog = () => {
  act(() => {
    openDesktopConnectDialog(jest.fn().mockResolvedValue(undefined));
  });
};

describe("DesktopConnectDialogGate", () => {
  afterEach(() => {
    act(() => {
      closeDesktopConnectDialog();
    });
  });

  it("does not load the dialog until the connect flow opens it", () => {
    const { container } = render(<DesktopConnectDialogGate />);

    expect(container).toBeEmptyDOMElement();
    expect(mockDialogModuleLoaded).not.toHaveBeenCalled();
    expect(mockDialogMounted).not.toHaveBeenCalled();
  });

  it("loads the dialog when it opens and mounts it once across close and reopen", async () => {
    render(<DesktopConnectDialogGate />);

    openDialog();
    expect(
      await screen.findByTestId("desktop-connect-dialog")
    ).toBeInTheDocument();
    expect(mockDialogModuleLoaded).toHaveBeenCalledTimes(1);
    expect(mockDialogMounted).toHaveBeenCalledTimes(1);

    act(() => {
      closeDesktopConnectDialog();
    });
    expect(screen.getByTestId("desktop-connect-dialog")).toBeInTheDocument();

    openDialog();
    expect(screen.getAllByTestId("desktop-connect-dialog")).toHaveLength(1);
    expect(mockDialogMounted).toHaveBeenCalledTimes(1);
  });
});
