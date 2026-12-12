import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type {
  ChainIdentityRead,
  IdentityControlRead,
  readIdentityValidators,
} from "@/lib/identity-page/chainReads";
import type { WalletHoldings } from "@/lib/identity-page/walletHoldings";
import fixture from "../../../../tests/support/identityPageFixture.json";

/** Made-up identities for the identity page's tests; they belong to no one. */
export const north = fixture.northlight;
export const quiet = fixture.quietharbor;

const hex = (value: string) => value as `0x${string}`;

export function apiIdentity(which: "northlight" | "quietharbor"): ApiIdentity {
  const wallets =
    which === "northlight"
      ? [north.primary, north.validatorWallet, north.madeWallet]
      : quiet.wallets;
  return {
    id: which === "northlight" ? north.profileId : quiet.profileId,
    handle: which,
    normalised_handle: which,
    display: which,
    primary_wallet: wallets[0],
    consolidation_key: wallets.join("-"),
    level: which === "northlight" ? 134 : 61,
    wallets: wallets.map((wallet) => ({
      wallet,
      display: wallet,
      tdh: 0,
    })),
  } as unknown as ApiIdentity;
}

export function chainIdentity(
  which: "northlight" | "quietharbor"
): ChainIdentityRead {
  const source = which === "northlight" ? north : quiet;
  const wallets =
    which === "northlight"
      ? [north.primary, north.validatorWallet, north.madeWallet]
      : quiet.wallets;
  return {
    principalId: hex(source.principalId),
    kind: "identity",
    status: "active",
    handle: which,
    anchor: hex(wallets[0]!),
    primary: hex(wallets[0]!),
    wallets: wallets.map(hex),
    profile: null,
    createdHeight: source.createdHeight,
    mergedInto: null,
    level: { level: which === "northlight" ? 134 : 61 },
  };
}

export const NORTH_VALIDATORS: Awaited<
  ReturnType<typeof readIdentityValidators>
> = {
  standsFor: hex(north.validatorWallet),
  validators: [
    {
      code: "9f3a2c71",
      wallet: hex(north.validatorWallet),
      sharePercent: 50,
      sinceMs: Date.parse("2026-11-20T00:00:00Z"),
    },
    {
      code: "c7d2e9a4",
      wallet: hex(north.validatorWallet),
      sharePercent: 50,
      sinceMs: Date.parse("2026-12-01T00:00:00Z"),
    },
  ],
};

export const NORTH_HOLDINGS: WalletHoldings[] = [
  {
    wallet: hex(north.primary),
    balance: "12480.5",
    assets: [{ symbol: "GOLD", amount: "120" }],
    pieces: 8,
    works: 2,
    partial: false,
    waiting: "0",
  },
  {
    wallet: hex(north.validatorWallet),
    balance: "3200",
    assets: [],
    pieces: 0,
    works: 0,
    partial: false,
    waiting: "25",
  },
  {
    wallet: hex(north.madeWallet),
    balance: "0",
    assets: [],
    pieces: 0,
    works: 0,
    partial: false,
    waiting: "0",
  },
];

export const NORTH_CONTROL: IdentityControlRead = {
  // As the chain answers it: northlight's policy is in force, so
  // seniority decides no change of its wallets.
  control: {
    controlRule: true,
    decides: false,
    policyInForce: true,
    seniors: 2,
    wallets: [
      { wallet: hex(north.primary), standing: "senior" },
      { wallet: hex(north.validatorWallet), standing: "senior" },
      { wallet: hex(north.madeWallet), standing: "junior" },
    ],
    pending: [],
  } as unknown as IdentityControlRead["control"],
  rulesInForce: true,
  rules: { signing: { kind: "any", n: 2 }, recovery: true },
  devices: 2,
  autoApprove: 1,
  joinsAlone: [hex(north.primary), hex(north.validatorWallet)],
  policyMembers: [
    { address: hex(north.primary), bound: true },
    { address: hex(north.validatorWallet), bound: true },
  ],
  waitingNames: [],
};

/** A settled react-query result for a mocked hook. */
export function settled<T>(data: T) {
  return {
    data,
    isPending: false,
    isSuccess: true,
    isError: false,
    refetch: jest.fn(),
  };
}
