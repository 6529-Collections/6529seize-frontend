import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { Hex } from "viem";

import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import { DoSigners } from "@/components/transactions/do/DoSigners";
import type { MessageKey } from "@/i18n/messages";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { SignerPicks } from "@/lib/chain-transactions/do/doAsk";
import type { DoSigner } from "@/lib/chain-transactions/do/entry";

/**
 * Who else signs (DoSigners.tsx): a fixed role's wallets by handle where
 * the identity has one; where the person picks, a tick for each wallet
 * that can still help make a set the chain takes, and words until the
 * wallets picked are one (pickRules.ts signerWallets).
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityByWallet: jest.fn() },
}));

const byWallet = chainGateway.getIdentityByWallet as jest.Mock;

const ZERO: Hex = "0x00000000000000000000000000000000000000f0";
const A: Hex = "0x00000000000000000000000000000000000000a1";
const B: Hex = "0x00000000000000000000000000000000000000b2";
const C: Hex = "0x00000000000000000000000000000000000000c3";
const D: Hex = "0x00000000000000000000000000000000000000d4";
const WORDS = "transactions.doScreen.signers.head" as MessageKey;
const PICK_MORE = "Choose who else signs to go on.";

const THREE = [A, B, C];
/** Any 2 of A, B and C, or D alone: only some picks make a smallest set. */
const TWO_OR_D: DoSigner = {
  role: 2,
  words: WORDS,
  wallets: () => [A, B, C, D],
  pick: {
    complete: (picked) =>
      (picked.length === 2 && picked.every((w) => THREE.includes(w))) ||
      (picked.length === 1 && picked[0] === D),
    helps: (picked, wallet) =>
      picked.length === 0 ||
      (picked.length === 1 &&
        [...picked, wallet].every((w) => THREE.includes(w))),
  },
};
/** A role every one of whose wallets signs. */
const FIXED: DoSigner = { role: 4, words: WORDS, wallets: () => [A, B] };

function renderSigners(
  roles: readonly {
    readonly signer: DoSigner;
    readonly wallets: readonly Hex[];
  }[],
  entryZero: Hex | null = ZERO,
  onPicks: (role: number, wallets: readonly Hex[]) => void = () => undefined,
  busy = false
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function Held() {
    const [picks, setPicks] = useState<SignerPicks>({});
    return (
      <DoSigners
        locale="en-US"
        roles={roles}
        entryZero={entryZero}
        body={{}}
        reads={null}
        picks={picks}
        busy={busy}
        onPicks={(role, wallets) => {
          onPicks(role, wallets);
          setPicks((prev) => ({ ...prev, [role]: wallets }));
        }}
      />
    );
  }
  return render(
    <QueryClientProvider client={client}>
      <Held />
    </QueryClientProvider>
  );
}

/** A wallet's tick, by the short address it is named with. */
const tick = (wallet: Hex) =>
  screen.getByRole("checkbox", { name: shortHex(wallet) });

beforeEach(() => {
  byWallet.mockReset();
  byWallet.mockResolvedValue(null);
});

describe("DoSigners", () => {
  it("shows nothing where no other wallet signs", () => {
    const { container } = renderSigners([{ signer: FIXED, wallets: [] }]);
    expect(container).toBeEmptyDOMElement();
  });

  it("names a fixed role's wallets by handle where the identity has one", async () => {
    byWallet.mockImplementation((wallet: Hex) =>
      Promise.resolve(wallet === A ? { handle: "alice" } : null)
    );
    renderSigners([{ signer: FIXED, wallets: [A, B] }]);
    expect(
      await screen.findByText(`@alice (${shortHex(A)})`)
    ).toBeInTheDocument();
    expect(screen.getByText(shortHex(B))).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(PICK_MORE)).not.toBeInTheDocument();
  });

  it("offers a wallet only while it helps, and asks for more until the pick is a set", () => {
    const onPicks = jest.fn<void, [number, readonly Hex[]]>();
    renderSigners([{ signer: TWO_OR_D, wallets: [A, B, C, D] }], ZERO, onPicks);
    expect(screen.getByText(PICK_MORE)).toBeInTheDocument();
    for (const wallet of [A, B, C, D]) {
      expect(tick(wallet)).toBeEnabled();
    }

    fireEvent.click(tick(D));
    expect(onPicks).toHaveBeenLastCalledWith(2, [D]);
    expect(screen.queryByText(PICK_MORE)).not.toBeInTheDocument();
    for (const wallet of THREE) {
      expect(tick(wallet)).toBeDisabled();
    }
    // A wallet picked can always be taken off.
    expect(tick(D)).toBeEnabled();

    fireEvent.click(tick(D));
    fireEvent.click(tick(A));
    expect(onPicks).toHaveBeenLastCalledWith(2, [A]);
    expect(screen.getByText(PICK_MORE)).toBeInTheDocument();
    expect(tick(D)).toBeDisabled();
    expect(tick(B)).toBeEnabled();

    fireEvent.click(tick(B));
    expect(onPicks).toHaveBeenLastCalledWith(2, [A, B]);
    expect(screen.queryByText(PICK_MORE)).not.toBeInTheDocument();
    expect(tick(C)).toBeDisabled();
  });

  it("takes no tick while the change is checked, reviewed or signed", () => {
    const onPicks = jest.fn<void, [number, readonly Hex[]]>();
    renderSigners([{ signer: TWO_OR_D, wallets: [A, D] }], ZERO, onPicks, true);
    for (const wallet of [A, D]) {
      expect(tick(wallet)).toBeDisabled();
    }
    fireEvent.click(tick(D));
    expect(onPicks).not.toHaveBeenCalled();
  });

  it("asks for more while no wallet is connected", () => {
    renderSigners([{ signer: TWO_OR_D, wallets: [D] }], null);
    fireEvent.click(tick(D));
    expect(tick(D)).toBeChecked();
    expect(screen.getByText(PICK_MORE)).toBeInTheDocument();
  });

  it("asks for more when the wallet that signs first is among those picked", () => {
    renderSigners([{ signer: TWO_OR_D, wallets: [D] }], D);
    fireEvent.click(tick(D));
    expect(tick(D)).toBeChecked();
    expect(screen.getByText(PICK_MORE)).toBeInTheDocument();
  });
});
