import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  encodeFunctionData,
  getAddress,
  type Hex,
  numberToHex,
  parseAbiItem,
  zeroAddress,
} from "viem";
import BrowserWalletTransactionView from "@/components/desktop/BrowserWalletTransactionView";
import { checkWalletTransaction } from "@/lib/desktop/wallet-transactions";
import { describeWalletTransaction } from "@/lib/desktop/wallet-transactions/describe";
import { VECTOR_FROM } from "@/__tests__/fixtures/desktop-wallet-transactions/vectors";

const ETH = 10n ** 18n;
const OTHER = "0x1111111111111111111111111111111111111111";
const COLLECTIONS = ["memes", "nextgen"] as const;
const WARNING = "This sends more than 1 ETH.";
const readContract = jest.fn();
const call = jest.fn();

jest.mock("wagmi", () => ({
  usePublicClient: () => ({ uid: "mock-mint", call, readContract }),
}));

function showMint(
  collection: (typeof COLLECTIONS)[number],
  unitPrice: bigint,
  recipient: Hex = VECTOR_FROM,
  currentPrice = unitPrice
) {
  const memes = collection === "memes";
  const to = memes
    ? "0x26bbea7803dcac346d5f5f135b57cf2c752a02be"
    : "0x6113fd2c91514e84e6149c6ede47f2e09545253a";
  const data = memes
    ? encodeFunctionData({
        abi: [
          parseAbiItem(
            "function mintBatch(address,uint256,uint16,uint32[],bytes32[][],address)"
          ),
        ],
        functionName: "mintBatch",
        args: [
          "0x33fd426905f149f8376e227d0c9d3340aad17af1",
          7n,
          10,
          [],
          [],
          recipient,
        ],
      })
    : encodeFunctionData({
        abi: [
          parseAbiItem(
            "function mint(uint256,uint256,uint256,string,address,bytes32[],address,uint256)"
          ),
        ],
        functionName: "mint",
        args: [1n, 10n, 0n, "", recipient, [], zeroAddress, 0n],
      });
  const value = 10n * unitPrice;
  const transaction = { from: VECTOR_FROM, to, data, value };
  const checked = checkWalletTransaction(transaction, 1);
  if (!checked.ok) throw new Error("Expected an allowed mint");
  call.mockResolvedValue({ data: "0x" });
  readContract.mockImplementation(
    ({ functionName }: { functionName: string }) => {
      if (functionName === "getClaim") {
        return Promise.resolve({ cost: currentPrice });
      }
      if (functionName === "MINT_FEE") return Promise.resolve(0n);
      if (functionName === "getPrice") return Promise.resolve(currentPrice);
      throw new Error("Unexpected price call");
    }
  );
  render(
    <BrowserWalletTransactionView
      locale="en-US"
      request={{
        method: "eth_sendTransaction",
        address: getAddress(VECTOR_FROM),
        chainId: 1,
        transaction: { ...transaction, value: numberToHex(value) },
      }}
      description={describeWalletTransaction(checked, VECTOR_FROM, value)}
      expiresAt={Date.now() + 300_000}
    >
      {(canSend) => (
        <button type="button" disabled={!canSend}>
          Send
        </button>
      )}
    </BrowserWalletTransactionView>
  );
}

describe.each(COLLECTIONS)("%s mint warnings", (collection) => {
  it("warns above one ether without adding a confirmation", async () => {
    showMint(collection, ETH / 10n + 1n);
    await screen.findByText("The amount matches the current price.");
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("omits the warning at exactly one ether", async () => {
    showMint(collection, ETH / 10n);
    await screen.findByText("The amount matches the current price.");
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("keeps Send disabled when the current price differs", async () => {
    showMint(collection, ETH / 10n + 1n, VECTOR_FROM, ETH / 10n);
    await screen.findByText(/The amount does not match the current price/);
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("keeps the recipient warning and the required confirmation", async () => {
    showMint(collection, ETH / 10n + 1n, OTHER);
    await screen.findByText("The amount matches the current price.");
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(screen.getByText(/what you mint goes to/)).toBeInTheDocument();
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "I understand" })
    );
    expect(send).toBeEnabled();
  });
});
