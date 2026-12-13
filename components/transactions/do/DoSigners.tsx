"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";

import {
  CHAIN_LABEL_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { DoSigner } from "@/lib/chain-transactions/do/entry";

import { TX_MONO } from "../txUi";
import { txKey } from "../useTxBase";

/** A wallet by its identity's handle where it has one, and its short address. */
function SignerWallet({
  locale,
  wallet,
}: {
  readonly locale: SupportedLocale;
  readonly wallet: Hex;
}) {
  const named = useQuery({
    queryKey: txKey("by-wallet", wallet),
    queryFn: ({ signal }) => chainGateway.getIdentityByWallet(wallet, signal),
    staleTime: 60_000,
  });
  const handle = named.data?.handle ?? null;
  return (
    <li className="tw-text-sm tw-text-iron-100">
      {handle === null ? (
        <span className={TX_MONO}>{shortHex(wallet)}</span>
      ) : (
        t(locale, "transactions.doScreen.signers.named", {
          handle: `@${handle}`,
          wallet: shortHex(wallet),
        })
      )}
    </li>
  );
}

/**
 * Who else signs the change, role by role, in the entry's words: each
 * role's wallets as the draft will list them. Nothing shows where no other
 * wallet signs.
 */
export function DoSigners({
  locale,
  roles,
}: {
  readonly locale: SupportedLocale;
  readonly roles: readonly {
    readonly signer: DoSigner;
    readonly wallets: readonly Hex[];
  }[];
}) {
  const shown = roles.filter((role) => role.wallets.length > 0);
  if (shown.length === 0) {
    return null;
  }
  return (
    <section data-signers="" className="tw-flex tw-flex-col tw-gap-3">
      <h2 className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.doScreen.signers.head")}
      </h2>
      {shown.map(({ signer, wallets }) => (
        <div key={signer.role}>
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">
            {t(locale, signer.words)}
          </p>
          <ul className="tw-mb-0 tw-mt-1 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0">
            {wallets.map((wallet) => (
              <SignerWallet key={wallet} locale={locale} wallet={wallet} />
            ))}
          </ul>
        </div>
      ))}
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "transactions.doScreen.signers.each")}
      </p>
    </section>
  );
}
