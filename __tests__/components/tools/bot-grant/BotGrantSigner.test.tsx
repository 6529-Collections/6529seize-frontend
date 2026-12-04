import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

import BotGrantSigner from "@/components/tools/bot-grant/BotGrantSigner";
import {
  botGrantTypedData,
  PINNED_BOT_GRANTS,
  type PinnedBotGrant,
} from "@/lib/bot-grants/pinned-grants";
import { DESKTOP_BROWSER_WALLET_CONNECTOR_ID } from "@/wagmiConfig/desktopBrowserWalletConnector";

type Wallet = {
  address: string | undefined;
  isConnected: boolean;
  connector?: { id: string } | undefined;
};

let wallet: Wallet;
const seizeConnect = jest.fn();
const seizeConnectFresh = jest.fn(() => Promise.resolve());
const signAppGrant = jest.fn();

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect, seizeConnectFresh }),
}));
jest.mock("@/components/auth/useAppGrantSigner", () => ({
  useAppGrantSigner: () => signAppGrant,
}));
jest.mock("@/services/desktop/continueInBrowser", () => ({
  continueInBrowser: () => true,
  getWebsiteHost: () => "6529.io",
}));
jest.mock("wagmi", () => ({
  useAccount: () => ({
    address: wallet.address,
    isConnected: wallet.isConnected,
    connector: wallet.connector,
  }),
}));

// Hardhat's first test account, never a real wallet: it stands in for a bot
// wallet whose key the test holds, so a real signature can be checked.
const TEST_ACCOUNT = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const TEST_WALLET = TEST_ACCOUNT.address.toLowerCase();
const DEPLOYER_WALLET = "0x4b76837f8d8ad0a28590d06e53dcd44b6b7d4554";
const DEPLOYER_CHECKSUMMED = "0x4B76837F8D8Ad0A28590d06E53dCD44b6B7D4554";
const SUBS_WALLET = "0x6496c16a6d7266602eed35dc1a5969c17aa5d043";
const OTHER_WALLET = "0x1111111111111111111111111111111111111111";

// Test grants: one the test account can sign, one it can't, one invalid
// (its expiry is a minute off the 180 days the backend rebuilds).
const GRANTS: readonly PinnedBotGrant[] = [
  {
    handle: "help6529",
    wallet: TEST_WALLET,
    deviceKeyHex:
      "0x3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c",
    issuedAtSeconds: 1796169600,
    expiresAtSeconds: 1811721600,
  },
  {
    handle: "6529Deployer",
    wallet: DEPLOYER_WALLET,
    deviceKeyHex:
      "0xd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
    issuedAtSeconds: 1796169845,
    expiresAtSeconds: 1811721840,
  },
  {
    handle: "subs6529",
    wallet: SUBS_WALLET,
    deviceKeyHex:
      "0xbfd8fec329fbfaeb9391bf35b6b45d96f02af3b8fc573137942b4acecabfadc4",
    issuedAtSeconds: 1796162220,
    expiresAtSeconds: 1811714280,
  },
];

/** viem's overloads do not take the grant's v1 | v2 typed-data union. */
const signAs = (signer: PrivateKeyAccount, typedData: unknown) =>
  signer.signTypedData(
    typedData as Parameters<PrivateKeyAccount["signTypedData"]>[0]
  );

function connect(address: string) {
  wallet = { ...wallet, address, isConnected: true };
}

function open(grants: readonly PinnedBotGrant[] = GRANTS) {
  return render(<BotGrantSigner grants={grants} />);
}

async function clickSign() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Sign/ }));
  });
}

/** 2026-12-02T12:00:00Z: inside every test and pinned grant's validity. */
const NOW_MS = 1796212800000;

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
  wallet = { address: undefined, isConnected: false };
  seizeConnect.mockReset();
  seizeConnectFresh.mockClear();
  signAppGrant.mockReset();
  globalThis.fetch = jest.fn(() =>
    Promise.reject(new Error("the page must not call the network"))
  ) as typeof fetch;
});

afterEach(() => {
  expect(globalThis.fetch).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});

describe("the bot grant page", () => {
  it("asks for a wallet first", () => {
    open();
    expect(
      screen.getByRole("heading", { name: "Connect the bot's wallet" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /works with the wallet of help6529, 6529Deployer, or subs6529\./
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
    expect(seizeConnect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /^Sign/ })).toBeNull();
  });

  it("offers nothing to sign to a wallet that no bot uses", () => {
    connect(OTHER_WALLET);
    open();
    expect(
      screen.getByRole("heading", { name: "This wallet isn't a bot wallet" })
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole("heading", { name: "This wallet isn't a bot wallet" })
        .closest("section")
    ).toHaveTextContent(
      `There is nothing to sign with ${OTHER_WALLET}. Connect the wallet of help6529, 6529Deployer, or subs6529.`
    );
    expect(screen.queryByRole("button", { name: /^Sign/ })).toBeNull();
    expect(screen.queryByText(/sign its own posts/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Connect another wallet" })
    );
    expect(seizeConnectFresh).toHaveBeenCalledTimes(1);
  });

  it("offers only the connected bot's grant, in plain words", async () => {
    connect(DEPLOYER_WALLET.toUpperCase().replace("0X", "0x"));
    signAppGrant.mockResolvedValue({ userRejected: true });
    open();

    expect(
      screen.getByRole("heading", {
        name: "Let 6529Deployer sign its own posts",
      })
    ).toBeInTheDocument();
    expect(screen.queryByText(/help6529 sign/)).toBeNull();
    expect(screen.queryByText(/subs6529 sign/)).toBeNull();
    // Checksummed, as wallets show it: in the wallet row and the signing line.
    expect(screen.getAllByText(DEPLOYER_CHECKSUMMED)).toHaveLength(2);
    expect(screen.queryByText(DEPLOYER_WALLET)).toBeNull();
    expect(
      screen.getByText("Post and react in waves as 6529Deployer.")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Move funds, rename 6529Deployer, add devices, act as an admin or read encrypted messages."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("In 6529's locked-down cloud account.")
    ).toBeInTheDocument();
    // The key and times exactly as signed, the key shortened as the wallet's
    // message shows it ("(Device key d75a9801...f707511a)").
    expect(screen.getByText("d75a9801...f707511a")).toBeInTheDocument();
    expect(
      screen.getByText(
        "0xd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a"
      )
    ).toBeInTheDocument();
    expect(screen.getByText("Show the full key")).toBeInTheDocument();
    // The statement (not the whole signed message) ends with the key.
    expect(
      screen.getByText("The statement your wallet shows ends with this key.")
    ).toBeInTheDocument();
    expect(
      botGrantTypedData("6529Deployer", GRANTS)?.message.statement
    ).toMatch(/\(Device key d75a9801\.\.\.f707511a\)$/);
    expect(screen.getByText("December 2, 2026, 00:04 UTC")).toBeInTheDocument();
    // The UTC day the signed statement names ("until 31 May 2027"), labelled UTC.
    expect(
      screen.getAllByText("May 31, 2027, 00:04 UTC", { exact: false })
    ).toHaveLength(2);
    // What the wallet's fixed wording means on this page.
    expect(
      screen.getByText(
        "Your wallet's text says \"this device\" and \"your posts\". Here that means the bot's posting key, which 6529 holds, and 6529Deployer's posts. It doesn't mean your computer or your own posts."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("No transaction, no gas.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Sign/ })).toHaveLength(1);

    await clickSign();

    expect(signAppGrant).toHaveBeenCalledTimes(1);
    expect(signAppGrant).toHaveBeenCalledWith(
      botGrantTypedData("6529Deployer", GRANTS)
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "You declined in your wallet. Nothing was signed."
    );
    expect(screen.getByRole("button", { name: "Sign again" })).toBeEnabled();
  });

  it("matches a pinned wallet in any letter case", () => {
    connect(DEPLOYER_WALLET);
    open(
      GRANTS.map((grant) =>
        grant.handle === "6529Deployer"
          ? { ...grant, wallet: "0x4B76837F8D8Ad0A28590d06E53dCD44b6B7D4554" }
          : grant
      )
    );
    expect(
      screen.getByRole("heading", {
        name: "Let 6529Deployer sign its own posts",
      })
    ).toBeInTheDocument();
  });

  it("says it is waiting for the wallet and takes no second click", async () => {
    connect(DEPLOYER_WALLET);
    let answer: (value: { userRejected: true }) => void = () => undefined;
    signAppGrant.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    open();
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    await clickSign();

    expect(status).toHaveTextContent("Waiting for your wallet…");
    const button = screen.getByRole("button", { name: "Sign" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(signAppGrant).toHaveBeenCalledTimes(1);

    await act(async () => {
      answer({ userRejected: true });
    });
    expect(status).toHaveTextContent(
      "You declined in your wallet. Nothing was signed."
    );
  });

  it("keeps a late result from one bot off another bot's card", async () => {
    connect(DEPLOYER_WALLET);
    let answerDeployer: (value: { userRejected: true }) => void = () =>
      undefined;
    signAppGrant.mockReturnValueOnce(
      new Promise((resolve) => {
        answerDeployer = resolve;
      })
    );
    const view = open();
    await clickSign();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Waiting for your wallet…"
    );

    // The wallet switches to another bot while the first request is open.
    connect(TEST_WALLET);
    view.rerender(<BotGrantSigner grants={GRANTS} />);
    expect(
      screen.getByRole("heading", { name: "Let help6529 sign its own posts" })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    signAppGrant.mockImplementationOnce(async (typedData: unknown) => ({
      signature: await signAs(TEST_ACCOUNT, typedData),
    }));
    await clickSign();
    expect(
      screen.getByRole("heading", {
        name: "Signed. Copy this and send it to the 6529 team",
      })
    ).toBeInTheDocument();

    // The first bot's request ends late; the second bot's result stays.
    await act(async () => {
      answerDeployer({ userRejected: true });
    });
    expect(
      screen.getByRole("heading", {
        name: "Signed. Copy this and send it to the 6529 team",
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByText("You declined in your wallet. Nothing was signed.")
    ).toBeNull();
  });

  it("shows the signature once it recovers to the bot wallet, focused, with Copy", async () => {
    connect(TEST_WALLET);
    const writeText = jest.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    let signature = "";
    signAppGrant.mockImplementation(async (typedData: unknown) => {
      signature = await signAs(TEST_ACCOUNT, typedData);
      return { signature };
    });
    open();

    await clickSign();

    const heading = await screen.findByRole("heading", {
      name: "Signed. Copy this and send it to the 6529 team",
    });
    // Announced by the focus move alone: a region named by its heading, not
    // inside a live region.
    expect(heading).toHaveFocus();
    expect(heading.closest("[aria-live]")).toBeNull();
    const result = screen.getByRole("region", {
      name: "Signed. Copy this and send it to the 6529 team",
    });
    expect(result).toContainElement(screen.getByText(signature));
    expect(screen.getByText("Signature for help6529")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Sign/ })).toBeNull();
    const status = within(result).getByRole("status");
    expect(status).toBeEmptyDOMElement();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy signature" }));
    });
    expect(writeText).toHaveBeenCalledWith(signature);
    // The button keeps its name; the status says it copied.
    expect(
      screen.getByRole("button", { name: "Copy signature" })
    ).toBeInTheDocument();
    expect(status).toHaveTextContent("Copied the signature.");
  });

  it("says so when the clipboard is unavailable", async () => {
    connect(TEST_WALLET);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: jest.fn(() => Promise.reject(new Error("denied"))) },
    });
    signAppGrant.mockImplementation(async (typedData: unknown) => ({
      signature: await signAs(TEST_ACCOUNT, typedData),
    }));
    open();
    await clickSign();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy signature" }));
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't copy. Select the signature and copy it."
    );
  });

  it("shows an error, not the signature, when it recovers to another wallet", async () => {
    connect(DEPLOYER_WALLET);
    let signature = "";
    signAppGrant.mockImplementation(async (typedData: unknown) => {
      // Signed, but by a key that is not the bot wallet's.
      signature = await signAs(TEST_ACCOUNT, typedData);
      return { signature };
    });
    open();

    await clickSign();

    expect(screen.getByRole("alert")).toHaveTextContent(
      `The signature didn't come from ${DEPLOYER_CHECKSUMMED}, so there is nothing to send.`
    );
    expect(signature).toMatch(/^0x[0-9a-f]{130}$/);
    expect(screen.queryByText(signature)).toBeNull();
    expect(screen.queryByText(/^Signed\./)).toBeNull();
    expect(screen.getByRole("button", { name: "Sign again" })).toBeEnabled();
  });

  it("shows an error when the wallet fails", async () => {
    connect(DEPLOYER_WALLET);
    signAppGrant.mockResolvedValue({ error: new Error("boom") });
    open();

    await clickSign();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your wallet couldn't sign. Try again."
    );
  });

  it("offers nothing to sign for an invalid grant", () => {
    connect(SUBS_WALLET);
    open();
    expect(
      screen.getByRole("heading", { name: "Let subs6529 sign its own posts" })
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This bot's posting key can't be approved on this page"
    );
    expect(screen.queryByRole("button", { name: /^Sign/ })).toBeNull();
    expect(screen.queryByText("No transaction, no gas.")).toBeNull();
  });

  // The real pinned grants: each bot wallet is offered its own grant.
  it.each(PINNED_BOT_GRANTS.map((grant) => [grant.handle, grant] as const))(
    "offers the pinned %s grant to its wallet",
    async (handle, grant) => {
      connect(grant.wallet);
      signAppGrant.mockResolvedValue({ userRejected: true });
      open(PINNED_BOT_GRANTS);
      expect(
        screen.getByRole("heading", {
          name: `Let ${handle} sign its own posts`,
        })
      ).toBeInTheDocument();
      expect(screen.queryByRole("alert")).toBeNull();
      // The UTC days the signed data names: issuedAt 2026-12-01T21:57Z and
      // the statement's "until 30 May 2027".
      expect(
        screen.getByText("December 1, 2026, 21:57 UTC")
      ).toBeInTheDocument();
      expect(screen.getByText("May 30, 2027, 21:57 UTC")).toBeInTheDocument();
      expect(
        screen.getByText(
          `${grant.deviceKeyHex.slice(2, 10)}...${grant.deviceKeyHex.slice(-8)}`
        )
      ).toBeInTheDocument();
      await clickSign();
      expect(signAppGrant).toHaveBeenCalledWith(botGrantTypedData(handle));
    }
  );

  it("says before Sign how the approval can be undone", () => {
    connect(PINNED_BOT_GRANTS[0]!.wallet);
    open(PINNED_BOT_GRANTS);
    const undo = screen.getByText("If you change your mind").closest("div");
    expect(undo).toHaveTextContent(
      'Signed in as help6529 on 6529.io, you can revoke it any time under Preferences, Devices & security, where it is listed as "6529.io bot", once the bot starts posting with it. It also ends by itself on May 30, 2027, 21:57 UTC, and 6529 can stop using the key at any time.'
    );
    expect(
      screen.getByRole("link", { name: "Devices & security" })
    ).toHaveAttribute("href", "/preferences?tab=security");
    // It comes before the Sign button.
    const signButton = screen.getByRole("button", { name: "Sign" });
    expect(
      undo!.compareDocumentPosition(signButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("keeps the status region in the accessibility tree while it is empty", () => {
    connect(DEPLOYER_WALLET);
    open();
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    expect(status).toHaveClass("empty:tw-sr-only");
    expect(status).not.toHaveClass("empty:tw-hidden");
  });

  it("puts focus back on Sign after a decline", async () => {
    connect(DEPLOYER_WALLET);
    signAppGrant.mockResolvedValue({ userRejected: true });
    open();

    await clickSign();

    expect(screen.getByRole("button", { name: "Sign again" })).toHaveFocus();
  });

  it("puts focus back on Sign after a wallet failure", async () => {
    connect(DEPLOYER_WALLET);
    signAppGrant.mockResolvedValue({ error: new Error("wallet broke") });
    open();

    await clickSign();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your wallet couldn't sign. Try again."
    );
    expect(screen.getByRole("button", { name: "Sign again" })).toHaveFocus();
  });

  it("refuses a 64-byte compact signature the backend would not take", async () => {
    connect(TEST_WALLET);
    signAppGrant.mockImplementation(async (typedData: unknown) => {
      const full = await signAs(TEST_ACCOUNT, typedData);
      // EIP-2098 compact form: r and yParityAndS, 64 bytes.
      return { signature: full.slice(0, 130) };
    });
    open();

    await clickSign();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your wallet returned a signature in a form 6529 can't use"
    );
    expect(
      screen.queryByRole("heading", {
        name: "Signed. Copy this and send it to the 6529 team",
      })
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Sign again" })).toHaveFocus();
  });

  it("refuses a high-s signature the backend would not take", async () => {
    connect(TEST_WALLET);
    const n = BigInt(
      "0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"
    );
    signAppGrant.mockImplementation(async (typedData: unknown) => {
      const full = await signAs(TEST_ACCOUNT, typedData);
      const s = BigInt(`0x${full.slice(66, 130)}`);
      const v = Number.parseInt(full.slice(130, 132), 16);
      // The same signature with s flipped to n - s (and v flipped): still
      // recoverable, but not canonical.
      const highS = (n - s).toString(16).padStart(64, "0");
      const flippedV = (v === 27 ? 28 : 27).toString(16);
      return { signature: `${full.slice(0, 66)}${highS}${flippedV}` };
    });
    open();

    await clickSign();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your wallet returned a signature in a form 6529 can't use"
    );
  });

  it("says when to sign out, once signed", async () => {
    connect(TEST_WALLET);
    signAppGrant.mockImplementation(async (typedData: unknown) => ({
      signature: await signAs(TEST_ACCOUNT, typedData),
    }));
    open();

    await clickSign();

    expect(
      screen.getByText(
        "When you're done, you can sign out of 6529.io: signing in as help6529 was only needed to connect here."
      )
    ).toBeInTheDocument();
  });

  it("says the approval has ended, and offers no Sign, after the expiry", () => {
    jest.spyOn(Date, "now").mockReturnValue(1811721840 * 1000);
    connect(DEPLOYER_WALLET);
    open();

    expect(
      screen.getByRole("heading", { name: "This approval has ended" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "6529Deployer's posting key approval ended on May 31, 2027, 00:04 UTC, so there is nothing to sign here. Ask the 6529 team for a new one."
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Sign/ })).toBeNull();
    expect(signAppGrant).not.toHaveBeenCalled();
  });

  it.each(["timer-first", "wallet-first"])(
    "discards a late wallet signature and shows expiry (%s)",
    async (order) => {
      const expiresAt = 1811721600 * 1000;
      jest.useFakeTimers({ now: expiresAt - 1000 });
      try {
        connect(TEST_WALLET);
        let finish: (result: { signature: string }) => void = () => {};
        signAppGrant.mockReturnValue(
          new Promise((resolve) => {
            finish = resolve;
          })
        );
        const signature = await signAs(
          TEST_ACCOUNT,
          botGrantTypedData("help6529", GRANTS)
        );
        open();
        await clickSign();
        expect(signAppGrant).toHaveBeenCalledTimes(1);

        if (order === "timer-first") {
          act(() => jest.advanceTimersByTime(1000));
          expect(
            screen.getByRole("heading", { name: "This approval has ended" })
          ).toBeVisible();
        } else {
          jest.setSystemTime(expiresAt);
        }
        await act(async () => finish({ signature }));
        expect(
          screen.getByRole("heading", { name: "This approval has ended" })
        ).toBeVisible();
        expect(screen.queryByText(signature)).toBeNull();
        expect(
          screen.queryByRole("button", { name: "Copy signature" })
        ).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    }
  );

  it("names the wallet that signs and offers another", () => {
    connect(DEPLOYER_WALLET);
    open();
    expect(
      screen.getByText("Signing with this wallet:", { exact: false })
    ).toHaveTextContent(`Signing with this wallet: ${DEPLOYER_CHECKSUMMED}`);
    fireEvent.click(
      screen.getByRole("button", { name: "Connect another wallet" })
    );
    expect(seizeConnectFresh).toHaveBeenCalledTimes(1);
  });

  it("sends 6529 Desktop's forwarded wallet to the website", () => {
    wallet = {
      address: DEPLOYER_WALLET,
      isConnected: true,
      connector: { id: DESKTOP_BROWSER_WALLET_CONNECTOR_ID },
    };
    open();
    expect(
      screen.getByRole("button", { name: "Continue in your browser" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Sign/ })).toBeNull();
  });
});
