import { act, render, screen } from "@testing-library/react";
import DesktopConnectDialogGate from "@/components/desktop/DesktopConnectDialogGate";
import {
  closeDesktopConnectDialog,
  openDesktopConnectDialog,
} from "@/services/desktop/desktopConnectDialog";

const mockDialogModuleLoaded = jest.fn();

jest.mock("@/components/desktop/DesktopConnectDialog", () => {
  mockDialogModuleLoaded();
  return {
    __esModule: true,
    default: () => <div data-testid="desktop-connect-dialog" />,
  };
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
  });

  it("loads the dialog when it opens and keeps it mounted after it closes", async () => {
    render(<DesktopConnectDialogGate />);

    openDialog();
    expect(
      await screen.findByTestId("desktop-connect-dialog")
    ).toBeInTheDocument();
    expect(mockDialogModuleLoaded).toHaveBeenCalledTimes(1);

    act(() => {
      closeDesktopConnectDialog();
    });
    expect(screen.getByTestId("desktop-connect-dialog")).toBeInTheDocument();

    openDialog();
    expect(screen.getAllByTestId("desktop-connect-dialog")).toHaveLength(1);
  });
});
