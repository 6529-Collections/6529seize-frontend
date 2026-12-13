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
import type { SignerPicks } from "@/lib/chain-transactions/do/doAsk";
import type { DoBody, DoSigner } from "@/lib/chain-transactions/do/entry";

import { TX_MONO } from "../txUi";
import { txKey } from "../useTxBase";

/** A wallet by its identity's handle where it has one, and its short address. */
function SignerName({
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
  return handle === null ? (
    <span className={TX_MONO}>{shortHex(wallet)}</span>
  ) : (
    <>
      {t(locale, "transactions.doScreen.signers.named", {
        handle: `@${handle}`,
        wallet: shortHex(wallet),
      })}
    </>
  );
}

/** One role whose signers the person picks: a tick for each wallet. */
function PickedRole({
  locale,
  signer,
  wallets,
  body,
  reads,
  picked,
  onPicks,
}: {
  readonly locale: SupportedLocale;
  readonly signer: DoSigner & { readonly pick: NonNullable<DoSigner["pick"]> };
  readonly wallets: readonly Hex[];
  readonly body: DoBody;
  readonly reads: unknown;
  readonly picked: readonly Hex[];
  readonly onPicks: (wallets: readonly Hex[]) => void;
}) {
  const { pick } = signer;
  const complete = pick.complete(picked, body, reads);
  return (
    <>
      <ul className="tw-mb-0 tw-mt-1 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0">
        {wallets.map((wallet) => {
          const on = picked.includes(wallet);
          // A wallet is offered only while it helps toward a set the chain
          // takes; one already picked can always be taken off.
          const offered = on || pick.helps(picked, wallet, body, reads);
          return (
            <li key={wallet} className="tw-text-sm tw-text-iron-100">
              <label className="tw-flex tw-items-center tw-gap-2">
                <input
                  type="checkbox"
                  className="tw-h-4 tw-w-4"
                  checked={on}
                  disabled={!offered}
                  onChange={(event) =>
                    onPicks(
                      event.target.checked
                        ? [...picked, wallet]
                        : picked.filter((w) => w !== wallet)
                    )
                  }
                />
                <SignerName locale={locale} wallet={wallet} />
              </label>
            </li>
          );
        })}
      </ul>
      {!complete && (
        <p
          className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400"
          data-signers-pick=""
        >
          {t(locale, "transactions.doScreen.signers.pickMore")}
        </p>
      )}
    </>
  );
}

/**
 * Who else signs the change, role by role, in the entry's words: each
 * role's wallets as the draft lists them, or, where the person picks who
 * signs, a tick for each wallet that can still help make a set the chain
 * takes. Nothing shows where no other wallet signs.
 */
export function DoSigners({
  locale,
  roles,
  body,
  reads,
  picks,
  onPicks,
}: {
  readonly locale: SupportedLocale;
  readonly roles: readonly {
    readonly signer: DoSigner;
    readonly wallets: readonly Hex[];
  }[];
  readonly body: DoBody;
  readonly reads: unknown;
  readonly picks: SignerPicks;
  readonly onPicks: (role: number, wallets: readonly Hex[]) => void;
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
      {shown.map(({ signer, wallets }) => {
        const { pick } = signer;
        return (
          <div key={signer.role}>
            <p className="tw-m-0 tw-text-sm tw-text-iron-300">
              {t(locale, signer.words)}
            </p>
            {pick === undefined ? (
              <ul className="tw-mb-0 tw-mt-1 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0">
                {wallets.map((wallet) => (
                  <li key={wallet} className="tw-text-sm tw-text-iron-100">
                    <SignerName locale={locale} wallet={wallet} />
                  </li>
                ))}
              </ul>
            ) : (
              <PickedRole
                locale={locale}
                signer={{ ...signer, pick }}
                wallets={wallets}
                body={body}
                reads={reads}
                picked={picks[signer.role] ?? []}
                onPicks={(next) => onPicks(signer.role, next)}
              />
            )}
          </div>
        );
      })}
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "transactions.doScreen.signers.each")}
      </p>
    </section>
  );
}
