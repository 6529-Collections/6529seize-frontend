import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TransferModal from "@/components/nft-transfer/TransferModal";
import {
  TransferProvider,
  useTransfer,
} from "@/components/nft-transfer/TransferState";
import { ContractType } from "@/types/enums";
import { useState } from "react";

const primary = "0x1111111111111111111111111111111111111111";
const secondary = "0x2222222222222222222222222222222222222222";
const profile = {
  profile_id: "collector",
  handle: "collector",
  level: 82,
  tdh: 128450,
  wallet: primary,
  wallets: [
    { display: "collector.eth", wallet: primary },
    { display: "vault.collector.eth", wallet: secondary },
  ],
};

export const continueInBrowser = () => false;
export const getWebsiteHost = () => "example.org";
export const useIdentity = () => ({ profile, isLoading: false });
export const searchIdentities = () => Promise.resolve([profile]);
export const getUserProfile = () => Promise.resolve(profile);
export const useBrowserLocale = () => "en-US";
export const useEnsAddress = () => ({});
export const useChainId = () => 1;
export const useAccount = () => ({
  address: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
});
export const useIsDesktopBrowserWallet = () => false;
export const desktopWalletSendsTransactions = () => false;
export const areEqualAddresses = (a: string | null, b: string | null) =>
  Boolean(a && a.toLowerCase() === b?.toLowerCase());
export const useResolvedIpfsUrl = () => ({ data: null });
export const getScaledResolvedImageUri = () => null;
export const ImageScale = {};
export const getLocaleDictionary = () => undefined;
export const loadLocaleDictionary = () => Promise.resolve();

// No provider or network. The test releases each wallet step separately.
// The UI paints the submitted state one frame before it requests a receipt.
// Listen up front so a fast confirmation in that frame cannot be lost.
const receipt = new Promise<{ status: string }>((resolve) =>
  globalThis.addEventListener("confirm", () => resolve({ status: "success" }), {
    once: true,
  })
);

export const usePublicClient = () => ({
  chain: { blockExplorers: { default: { url: "https://example.org" } } },
  readContract: () =>
    Promise.resolve("0x3333333333333333333333333333333333333333"),
  simulateContract: (request: unknown) => Promise.resolve({ request }),
  waitForTransactionReceipt: () => receipt,
});
export const useWalletClient = () => ({
  data: {
    writeContract: ({ args }: { args: string[] }) =>
      new Promise((resolve) => {
        if (args[1] !== secondary) throw new Error("Unexpected destination");
        globalThis.addEventListener("approve", () => resolve("0x1234"), {
          once: true,
        });
      }),
  },
});

function Fixture() {
  const [open, setOpen] = useState(false);
  const { select } = useTransfer();
  return (
    <>
      <button
        onClick={() => {
          select({
            key: "MEMES:595",
            contract: "0x33fd426905f149f8376e227d0c9d3340aad17af1",
            contractType: ContractType.ERC1155,
            tokenId: 595,
            qty: 4,
            max: 4,
            title: "The Memes #595",
          });
          setOpen(true);
        }}
      >
        Review
      </button>
      <TransferModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

createRoot(document.body).render(
  <QueryClientProvider client={new QueryClient()}>
    <TransferProvider>
      <Fixture />
    </TransferProvider>
  </QueryClientProvider>
);
