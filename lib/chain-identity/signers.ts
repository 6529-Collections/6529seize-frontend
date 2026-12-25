import { hashTypedData, type Hex } from "viem";
import type { Config } from "wagmi";
import { getAccount, signMessage, signTypedData } from "wagmi/actions";
import {
  ChainOperationError,
  normalizeWalletSignature,
  typedDataForSigning,
  type ChainSigner,
} from "./operation";
import type {
  profileDocumentTypedData,
  ProfileDocSignature,
} from "./profileDoc";
import { sessionFeeAboveCap, withinSessionFeeCap } from "./sessionFeeCap";
import { signWithSessionKey, type StoredSessionKey } from "./sessionKey";
import { addressWord } from "./state";

/** A wallet address as messages show it: 0x1234…abcd. */
export const shortWallet = (address: string): string =>
  `${address.slice(0, 6)}…${address.slice(-4)}`;

/** Throws unless the connected wallet is `address`. */
function assertConnectedWallet(config: Config, address: Hex): Hex {
  const connected = getAccount(config).address;
  if (connected?.toLowerCase() !== address.toLowerCase()) {
    throw new ChainOperationError(
      "signer_mismatch",
      `Switch your wallet to ${shortWallet(address)} and try again.`,
      "WRONG_WALLET",
      { wallet: shortWallet(address) }
    );
  }
  return address;
}

/** The connected wallet signs the draft's typed data (keyType 1). */
export const walletSigner = (config: Config, address: Hex): ChainSigner => ({
  keyType: 1,
  sign: async (draft) => {
    const account = assertConnectedWallet(config, address);
    const signature = await signTypedData(config, {
      account,
      ...typedDataForSigning(draft.typedData),
    } as Parameters<typeof signTypedData>[1]);
    return normalizeWalletSignature(signature);
  },
});

/**
 * This browser's session key signs the draft's txId (keyType 2), and only
 * when its fee is within the cap (`sessionFeeCap`). Above it nothing is
 * signed; the caller lets the wallet sign once the page has said the fee.
 */
export const sessionSigner = (record: StoredSessionKey): ChainSigner => ({
  keyType: 2,
  sign: async (draft) => {
    if (!withinSessionFeeCap(draft)) {
      throw sessionFeeAboveCap(draft);
    }
    return signWithSessionKey(record.keyPair.privateKey, draft.txId);
  },
});

/** The connected wallet signs a plain message (`personal_sign`). */
export async function signWalletMessage(
  config: Config,
  address: Hex,
  message: string
): Promise<Hex> {
  const account = assertConnectedWallet(config, address);
  return signMessage(config, { account, message });
}

/**
 * Signs a later profile document (P37 4.2): EIP-712 `ProfileDocument` in
 * the 6529 Network domain, by this browser's session key when it has one,
 * else by the identity's wallet.
 */
export async function signProfileDocument(
  config: Config,
  signer:
    | { readonly kind: "wallet"; readonly address: Hex }
    | { readonly kind: "session"; readonly record: StoredSessionKey },
  typedData: ReturnType<typeof profileDocumentTypedData>
): Promise<ProfileDocSignature> {
  if (signer.kind === "session") {
    return {
      keyType: 2,
      keyId: signer.record.keyId,
      signature: await signWithSessionKey(
        signer.record.keyPair.privateKey,
        hashTypedData(typedData)
      ),
    };
  }
  const account = assertConnectedWallet(config, signer.address);
  const signature = await signTypedData(config, {
    account,
    ...typedData,
  } as Parameters<typeof signTypedData>[1]);
  return {
    keyType: 1,
    keyId: addressWord(signer.address),
    signature: normalizeWalletSignature(signature),
  };
}
