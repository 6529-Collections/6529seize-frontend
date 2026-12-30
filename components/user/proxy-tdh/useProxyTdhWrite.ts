"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import {
  mayStillGoIn,
  useChainAction,
} from "@/components/chain-identity/useChainAction";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import {
  ChainOperationError,
  draftOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { walletSigner } from "@/lib/chain-identity/signers";
import {
  ptdhSignStop,
  readPtdhSigning,
  type PtdhWriteOp,
} from "@/lib/chain-ptdh/signRules";
import { signStopText } from "@/lib/chain-ptdh/writeWords";
import type { ChainOperationRequest } from "@/lib/chain-waves/ops";
import { useProxyTdhSigner } from "./useProxyTdhSigner";

/** Which change runs: its operation, and the form or row that started it. */
interface ProxyTdhWriteTarget {
  readonly op: PtdhWriteOp;
  /** "grant", or the grant id of the row. */
  readonly key: string;
}

/** A change, built for the wallet that signs it, with what it does. */
interface ProxyTdhBuilt {
  readonly operation: ChainOperationRequest;
  /** Said before the wallet signs, as short paragraphs. */
  readonly note: readonly string[];
}

/**
 * One proxy TDH change at a time for an identity's own page: read the
 * signing rules, build the change for the connected wallet, draft it, show
 * its fee, sign with the wallet and wait for the block. The wallet must be
 * one of the signed-in identity's wallets (`useChainSigner`), and a change
 * its rules need more signatures for is stopped before any draft: this
 * page can't gather them. The proxy TDH lists are read again once a block
 * holds the change, on each move, and once its block is final.
 */
export function useProxyTdhWrite(principalId: Hex | null) {
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const { wallet: address, identity: sender } = useProxyTdhSigner();
  // A visited profile keys the panel by handle, recipient and wallet.
  // Invalidate the captured session synchronously on unmount or a sender change.
  const session = useRef(0);
  useLayoutEffect(() => {
    return () => {
      session.current += 1;
    };
  }, [address, config, principalId, sender?.id, sender?.consolidation_key]);
  const signer = useChainSigner();
  const queryClient = useQueryClient();
  const reread = useCallback(() => {
    for (const key of [
      QueryKey.PROXY_TDH,
      QueryKey.CHAIN_IDENTITY,
      QueryKey.PROFILE,
      QueryKey.PROFILE_LOGS,
      QueryKey.REP_OVERVIEW,
      QueryKey.CIC_OVERVIEW,
      QueryKey.REP_CATEGORIES,
      QueryKey.PROFILE_REP_CATEGORY_CONTRIBUTORS,
      "REP_CONTRIBUTORS",
      QueryKey.PROFILE_REP_RATINGS,
      QueryKey.WAVE_REP_RATING,
      QueryKey.PROFILE_RATING_LIST,
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  }, [queryClient]);
  const action = useChainAction(reread, { onMove: reread, wallet: address });
  const { prepare } = action;
  const returnTo = useRef<HTMLElement | null>(null);
  const locked =
    action.busy ||
    mayStillGoIn(action.state) ||
    action.state.kind === "confirm";
  useEffect(() => {
    if (locked || !returnTo.current) return;
    const trigger = returnTo.current;
    returnTo.current = null;
    if (document.activeElement === document.body && trigger.isConnected)
      trigger.focus();
  }, [locked]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [completedGrants, setCompletedGrants] = useState(0);
  const [target, setTarget] = useState<ProxyTdhWriteTarget | null>(null);
  const [note, setNote] = useState<readonly string[]>([]);

  const start = useCallback(
    (
      next: ProxyTdhWriteTarget,
      build: (wallet: Hex) => Promise<ProxyTdhBuilt> | ProxyTdhBuilt
    ) => {
      returnTo.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setTarget(next);
      setNote([]);
      void prepare(async () => {
        if (!config || principalId === null) {
          throw new ChainOperationError(
            "rejected",
            t(locale, "proxyTdh.write.noWallet")
          );
        }
        const wallet = signer(config);
        const started = session.current;
        const stillDirect = () =>
          session.current === started &&
          mounted.current &&
          signer(config).toLowerCase() === address;
        const check = async () => {
          const [facts, identity] = await Promise.all([
            readPtdhSigning(principalId, wallet),
            chainGateway.getIdentityByWallet(wallet),
          ]);
          if (
            wallet.toLowerCase() !== address ||
            identity?.principalId.toLowerCase() !== principalId.toLowerCase()
          ) {
            throw new ChainOperationError(
              "rejected",
              t(locale, "proxyTdh.write.noWallet")
            );
          }
          const stop = ptdhSignStop(next.op, facts, wallet);
          if (stop)
            throw new ChainOperationError(
              "rejected",
              signStopText(locale, next.op, stop)
            );
          const change = await build(wallet);
          return { ...change, authority: facts };
        };
        const built = await check();
        const reviewed = JSON.stringify(built);
        setNote(built.note);
        const signedBy = walletSigner(config, wallet);
        const discarded = () =>
          new ChainOperationError(
            "stated",
            t(locale, "proxyTdh.grant.discarded")
          );
        let signedPayload: string | undefined;
        return {
          draft: await draftOperation(
            built.operation.request,
            built.operation.primaryType
          ),
          signer: {
            keyType: signedBy.keyType,
            sign: async (draft) => {
              const fresh = await check();
              if (
                signedBy.keyType !== 1 ||
                !stillDirect() ||
                JSON.stringify(fresh) !== reviewed
              ) {
                throw new ChainOperationError(
                  "rejected",
                  t(locale, "proxyTdh.write.changed")
                );
              }

              // Discard a late result. Never ask for a second signature.
              const payload = JSON.stringify(draft);
              const signature = await signedBy.sign(draft);
              try {
                if (
                  stillDirect() &&
                  JSON.stringify(await check()) === reviewed &&
                  JSON.stringify(draft) === payload &&
                  stillDirect()
                ) {
                  signedPayload = payload;
                  return signature;
                }
              } catch {
                // A failed read cannot confirm what the sender reviewed.
              }
              throw discarded();
            },
          },
          submit: (draft, signature) =>
            submitAndAwait(
              draft,
              [{ role: 0, keyType: 1, sig: signature }],
              undefined,
              "included",
              undefined,
              () => {
                // Loading the nonce tracker may yield after the wallet returns.
                const payload = signedPayload;
                signedPayload = undefined;
                try {
                  if (
                    payload !== undefined &&
                    JSON.stringify(draft) === payload &&
                    stillDirect()
                  ) {
                    return undefined;
                  }
                } catch {
                  // A disconnected signer cannot confirm this change.
                }
                throw discarded();
              }
            ),
          payer:
            built.operation.request.principal === null ? "wallet" : "identity",
          afterFinal: (_draft, outcome) => {
            if (outcome === "final") {
              if (mounted.current && next.op === "PTDH_GRANT")
                setCompletedGrants((count) => count + 1);
              reread();
            }
          },
        };
      });
    },
    [address, config, locale, prepare, principalId, reread, signer]
  );

  return {
    completedGrants,
    state: action.state,
    confirm: action.confirm,
    cancel: action.cancel,
    start,
    target,
    note,
    /** While a change is on its way or waits to be signed, nothing else starts. */
    locked,
  } as const;
}

export type ProxyTdhWrite = ReturnType<typeof useProxyTdhWrite>;
