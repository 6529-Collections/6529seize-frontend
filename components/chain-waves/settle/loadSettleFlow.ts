/**
 * The settle flow in a chunk of its own (the request, its checks and the
 * wallet's signature), loaded only when the panel works out the fee or
 * settles.
 */
export const loadSettleFlow = () => import("@/lib/chain-waves/settle");
