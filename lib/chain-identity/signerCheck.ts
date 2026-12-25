import type { Hex } from "viem";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "./operation";
import { shortWallet } from "./signers";

/** What a write on the 6529 Network is checked against before anything is signed. */
interface ChainSignerScope {
  /** The wallet's current account, read when the write starts. */
  readonly wallet: Hex | undefined;
  /** The identity this site shows as signed in, or null. */
  readonly identity: ApiIdentity | null;
  /** The identity is still loading. */
  readonly loadingIdentity: boolean;
  /** The person is acting as a proxy for another identity. */
  readonly actingAsProxy: boolean;
}

const refuse = (
  locale: SupportedLocale,
  name: string,
  values: Readonly<Record<string, string>> = {}
): ChainOperationError =>
  new ChainOperationError(
    "signer_mismatch",
    t(locale, `chainIdentity.error.${name}` as MessageKey, values),
    name,
    values
  );

/**
 * The identity's wallets: its primary wallet and its listed wallets, the set
 * auth checks a signed-in wallet against (`isProfileForAddress`).
 */
const walletsOf = (identity: ApiIdentity): string[] =>
  [identity.primary_wallet, ...(identity.wallets ?? []).map((w) => w.wallet)]
    .filter((wallet): wallet is string => typeof wallet === "string")
    .map((wallet) => wallet.trim().toLowerCase())
    .filter((wallet) => wallet !== "");

/** The identity's handle, or what the site shows for one without a handle. */
const nameOf = (identity: ApiIdentity): string => {
  const handle = identity.handle?.trim() ?? "";
  return handle === "" ? identity.display : handle;
};

/**
 * Returns the wallet that signs a write, or throws without signing anything.
 * The 6529 Network takes the signer as the writer: a wallet that belongs to
 * another identity would change that identity, not the one this site shows.
 * So the wallet must be one of the signed-in identity's wallets, and a proxy,
 * which the 6529 Network doesn't know, can't write there.
 */
export function checkChainSigner(
  locale: SupportedLocale,
  { wallet, identity, loadingIdentity, actingAsProxy }: ChainSignerScope
): Hex {
  if (actingAsProxy) {
    throw refuse(locale, "PROXY_ACTIVE");
  }
  if (!wallet) {
    throw refuse(locale, "NO_WALLET");
  }
  if (identity === null) {
    throw refuse(
      locale,
      loadingIdentity ? "IDENTITY_LOADING" : "NOT_SIGNED_IN"
    );
  }
  if (!walletsOf(identity).includes(wallet.toLowerCase())) {
    throw refuse(locale, "OTHER_IDENTITY_WALLET", {
      wallet: shortWallet(wallet),
      handle: nameOf(identity),
    });
  }
  return wallet;
}
