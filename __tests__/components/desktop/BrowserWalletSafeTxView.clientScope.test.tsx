import { act, render, screen, waitFor } from "@testing-library/react";
import BrowserWalletSafeTxView from "@/components/desktop/BrowserWalletSafeTxView";
import { checkSafeTx } from "@/lib/desktop/wallet-safe-tx/check";
import { describeSafeTx } from "@/lib/desktop/wallet-safe-tx/describe";
import {
  buildSafeTxVectors,
  SAFE_TX_SIGNER,
} from "@/__tests__/fixtures/desktop-wallet-safe-tx/vectors";

const SAFE = "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68";
const CHECKING = "Checking the Safe and the registry on chain…";
const OK = /Checked: the Safe owns the registry/;

const readContract = jest.fn();
let clientUid = "public-config-client";
const handedOut: object[] = [];

// Like wagmi's usePublicClient: every call returns a new object (wagmi
// extends the config's client on each read) carrying that client's `uid`.
jest.mock("wagmi", () => ({
  usePublicClient: () => {
    const client = { uid: clientUid, readContract };
    handedOut.push(client);
    return client;
  },
}));

const answers: Record<string, unknown> = {
  getOwners: [SAFE_TX_SIGNER],
  getThreshold: 1n,
  nonce: 7n,
  owner: SAFE,
  pendingOwner: SAFE,
};
const answer = async ({ functionName }: { functionName: string }) =>
  answers[functionName];

/** One preflight run reads the Safe's owners once. */
const runs = () =>
  readContract.mock.calls.filter(
    ([args]) => (args as { functionName: string }).functionName === "getOwners"
  ).length;

function describeVector(name: string) {
  const vector = buildSafeTxVectors().find((item) => item.name === name)!;
  const parsed = JSON.parse(vector.payload) as {
    domain: Record<string, unknown>;
    message: Record<string, unknown>;
  };
  const checked = checkSafeTx(parsed.domain, parsed.message);
  if (!checked.ok) throw new Error(name);
  return { ...describeSafeTx(checked), key: vector.payload };
}

const description = describeVector(
  "governance.freeze alone on the test registry"
);

const view = () => (
  <BrowserWalletSafeTxView
    locale="en-US"
    signer={SAFE_TX_SIGNER}
    requestKey={description.key}
    description={description}
  >
    {(canSign) => (
      <button type="button" disabled={!canSign}>
        Sign
      </button>
    )}
  </BrowserWalletSafeTxView>
);

describe("BrowserWalletSafeTxView: the read client", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clientUid = "public-config-client";
    handedOut.length = 0;
    readContract.mockImplementation(answer);
  });

  it("settles when each render gets a new object for the same client", async () => {
    const { rerender } = render(view());
    expect(await screen.findByText(OK)).toBeInTheDocument();
    for (let index = 0; index < 5; index += 1) rerender(view());
    expect(screen.getByText(OK)).toBeInTheDocument();
    expect(runs()).toBe(1);
    // The mock did hand out a new object on every read.
    expect(handedOut.length).toBeGreaterThan(5);
    expect(new Set(handedOut).size).toBe(handedOut.length);
  });

  it("checks once more for a new client while mounted, then settles", async () => {
    const { rerender } = render(view());
    expect(await screen.findByText(OK)).toBeInTheDocument();
    expect(runs()).toBe(1);

    // The wallet adapter's config replaces the public one: another client.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    readContract.mockImplementation(async (args: { functionName: string }) => {
      await held;
      return answer(args);
    });
    clientUid = "adapter-config-client";
    rerender(view());
    expect(screen.getByText(CHECKING)).toBeInTheDocument();
    expect(screen.queryByText(OK)).not.toBeInTheDocument();
    await waitFor(() => expect(runs()).toBe(2));
    await act(async () => release());
    expect(await screen.findByText(OK)).toBeInTheDocument();

    for (let index = 0; index < 5; index += 1) rerender(view());
    expect(screen.getByText(OK)).toBeInTheDocument();
    expect(runs()).toBe(2);
  });
});
