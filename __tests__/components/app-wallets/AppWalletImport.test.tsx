import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppWalletImport from "@/components/app-wallets/AppWalletImport";
import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import { useAuth } from "@/components/auth/Auth";
import { ethers } from "ethers";

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => <img {...props} />,
}));
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false }),
}));
jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <svg data-testid="icon" />,
}));
jest.mock("@/components/app-wallets/AppWalletsContext");
jest.mock("@/components/auth/Auth");
jest.mock("ethers", () => ({ ethers: { Wallet: jest.fn() } }));

const mockedUseAppWallets = useAppWallets as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;
const walletMock = ethers.Wallet as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockedUseAuth.mockReturnValue({ setToast: jest.fn() });
  walletMock.mockReturnValue({ address: "0xabc", privateKey: "0x123" });
});

describe("AppWalletImport", () => {
  it("renders unsupported message when app wallets are not supported", () => {
    mockedUseAppWallets.mockReturnValue({ appWalletsSupported: false });
    render(<AppWalletImport />);
    expect(
      screen.getByText(/App Wallets are not supported on this platform/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /take me home/i })).toHaveAttribute(
      "href",
      "/"
    );
  });

  it("can switch between mnemonic and private key input", async () => {
    mockedUseAppWallets.mockReturnValue({ appWalletsSupported: true });
    const user = userEvent.setup();
    render(<AppWalletImport />);
    expect(screen.getByPlaceholderText("word 1")).toHaveAttribute(
      "type",
      "password"
    );
    expect(screen.getByLabelText("Recovery phrase word 1")).toBe(
      screen.getByPlaceholderText("word 1")
    );
    expect(screen.getByLabelText("Recovery phrase word 12")).toBe(
      screen.getByPlaceholderText("word 12")
    );
    expect(screen.getByRole("button", { name: /mnemonic/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await user.click(screen.getByRole("button", { name: /private key/i }));
    expect(screen.getByPlaceholderText(/private key/i)).toHaveAttribute(
      "type",
      "password"
    );
    expect(
      screen.getByRole("button", { name: /private key/i })
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: /mnemonic/i }));
    expect(screen.getByPlaceholderText("word 1")).toHaveAttribute(
      "type",
      "password"
    );
  });

  it("shows error when validating invalid private key", async () => {
    mockedUseAppWallets.mockReturnValue({ appWalletsSupported: true });
    walletMock.mockImplementationOnce(() => {
      throw new Error("invalid");
    });
    const user = userEvent.setup();
    render(<AppWalletImport />);
    await user.click(screen.getByRole("button", { name: /private key/i }));
    await user.type(screen.getByPlaceholderText(/private key/i), "badkey");
    await user.click(screen.getByRole("button", { name: /^validate$/i }));
    expect(await screen.findByText(/Error: invalid/i)).toBeInTheDocument();
  });

  it("ignores a validation result that resolves after the form is cleared", async () => {
    mockedUseAppWallets.mockReturnValue({ appWalletsSupported: true });
    const user = userEvent.setup();
    render(<AppWalletImport />);
    await user.click(screen.getByRole("button", { name: /private key/i }));
    await user.type(screen.getByPlaceholderText(/private key/i), "0x123");
    // ethers loads on demand, so clear before the validation can resolve.
    fireEvent.click(screen.getByRole("button", { name: /^validate$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^clear$/i }));
    await waitFor(() => expect(walletMock).toHaveBeenCalledWith("0x123"));
    expect(screen.queryByText(/private key is valid/i)).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/private key/i)).toHaveValue("");
    expect(screen.getByPlaceholderText(/private key/i)).toBeEnabled();
  });
});
