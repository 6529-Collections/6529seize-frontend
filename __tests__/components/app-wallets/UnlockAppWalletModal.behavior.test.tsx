import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { t } from "@/i18n/messages";
import { UnlockAppWalletModal } from "@/components/app-wallets/AppWalletModal";

const decryptData = jest.fn();
const areEqualAddresses = jest.fn();

jest.mock("@/components/app-wallets/app-wallet-helpers", () => ({
  decryptData: (...args: any[]) => decryptData(...args),
  getAppWalletNameError: () =>
    "Name can only contain alphanumeric characters and spaces",
  getAppWalletPassphraseError: () => null,
  getAppWalletPassphraseWhitespaceError: () =>
    "Password must not contain any whitespace characters",
}));
jest.mock("@/helpers/Helpers", () => ({
  areEqualAddresses: (...args: any[]) => areEqualAddresses(...args),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: jest.fn() }),
}));

jest.mock("@/components/app-wallets/AppWalletsContext", () => ({
  useAppWallets: () => ({ setError: jest.fn() }),
}));

describe("UnlockAppWalletModal", () => {
  beforeEach(() => {
    decryptData.mockReset();
    areEqualAddresses.mockReset();
  });

  test("localizes the unlock prompt without changing its token", () => {
    const languages = jest.spyOn(navigator, "languages", "get");
    languages.mockReturnValue(["fr-FR"]);
    try {
      const action = {
        label: t("fr-FR", "browserWalletNetwork.secretRevealAction"),
        warning: t("fr-FR", "browserWalletNetwork.privateKeyWarning"),
        confirmationText: "REVEAL",
      };
      render(
        <UnlockAppWalletModal
          show
          address="0x1"
          address_hashed=""
          sensitiveAction={action}
          onUnlock={jest.fn()}
          onHide={jest.fn()}
        />
      );
      expect(
        screen.getByRole("dialog", {
          name: t("fr-FR", "appWallet.modal.unlockTitle"),
        })
      ).toBeInTheDocument();
      expect(screen.getByText(action.warning)).toBeInTheDocument();
      expect(screen.getByLabelText(/Saisissez REVEAL/)).toHaveValue("");
      expect(
        screen.getByRole("button", {
          name: t("fr-FR", "appWallet.modal.unlock"),
        })
      ).toBeDisabled();
    } finally {
      languages.mockRestore();
    }
  });

  test("shows error when whitespace in password", async () => {
    const user = userEvent.setup();
    render(
      <UnlockAppWalletModal
        show
        address="0x1"
        address_hashed="enc"
        onUnlock={jest.fn()}
        onHide={jest.fn()}
      />
    );

    const input = screen.getByLabelText("Wallet Password");
    expect(screen.getByTestId("app-wallet-modal-actions").tagName).toBe("DIV");
    expect(screen.getByRole("dialog").querySelector("footer")).toBeNull();
    await user.type(input, "bad pass");

    await waitFor(() => {
      expect(
        screen.getByText("Password must not contain any whitespace characters")
      ).toBeInTheDocument();
    });
  }, 30000);

  test("calls onUnlock when password is correct", async () => {
    const user = userEvent.setup();
    decryptData.mockResolvedValue("0x1");
    areEqualAddresses.mockReturnValue(true);
    const onUnlock = jest.fn();
    const onHide = jest.fn();

    render(
      <UnlockAppWalletModal
        show
        address="0x1"
        address_hashed="enc"
        onUnlock={onUnlock}
        onHide={onHide}
      />
    );

    const input = screen.getByLabelText("Wallet Password");
    await user.type(input, "secret");
    await user.click(screen.getByRole("button", { name: "Unlock" }));

    await waitFor(() => {
      expect(decryptData).toHaveBeenCalledWith("0x1", "enc", "secret");
    });

    await waitFor(() => {
      expect(onUnlock).toHaveBeenCalledWith("secret");
      expect(onHide).toHaveBeenCalled();
    });
  }, 30000);

  test("prevents dismissal while wallet unlock is pending", async () => {
    let resolveDecryption: (address: string) => void = () => {};
    decryptData.mockReturnValue(
      new Promise<string>((resolve) => {
        resolveDecryption = resolve;
      })
    );
    areEqualAddresses.mockReturnValue(true);
    const onHide = jest.fn();
    const user = userEvent.setup();

    render(
      <UnlockAppWalletModal
        show
        address="0x1"
        address_hashed="enc"
        onUnlock={jest.fn()}
        onHide={onHide}
      />
    );

    await user.type(screen.getByLabelText("Wallet Password"), "secret");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    await waitFor(() => expect(decryptData).toHaveBeenCalled());

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    for (const closeButton of screen.getAllByRole("button", {
      name: "Close wallet dialog",
    })) {
      expect(closeButton).toBeDisabled();
    }
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onHide).not.toHaveBeenCalled();

    resolveDecryption("0x1");
    await waitFor(() => expect(onHide).toHaveBeenCalledTimes(1));
  }, 30000);
});
