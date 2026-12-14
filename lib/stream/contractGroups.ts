/**
 * How /stream/developers groups an instance's contracts, taken from the
 * contracts repo: docs/architecture.md names the permanent contracts and the
 * replaceable modules, src/sales holds the sale contracts and src/independent
 * the Independent Stream contracts. `abi` names the file under abi/ in that
 * repo; `name` is the deployed contract's name where it differs from `abi`.
 */
export type StreamContractGroup =
  | "permanent"
  | "governance"
  | "modules"
  | "sales"
  | "independent"
  | "supporting";

interface StreamContractInfo {
  readonly group: StreamContractGroup;
  readonly abi: string;
  readonly name?: string;
}

const STREAM_CONTRACT_GROUPS: readonly StreamContractGroup[] = [
  "permanent",
  "governance",
  "modules",
  "sales",
  "independent",
  "supporting",
];

/** Keyed by the SDK's address key, in the order shown within each group. */
const STREAM_CONTRACTS: Readonly<Record<string, StreamContractInfo>> = {
  stream: { group: "permanent", abi: "Stream6529" },
  streamEditions: { group: "permanent", abi: "StreamEditions6529" },
  streamDirectory: { group: "permanent", abi: "StreamDirectory6529" },
  workFacts: { group: "permanent", abi: "StreamWorkFacts6529" },
  splitLedger: { group: "permanent", abi: "SplitLedger" },
  revenueEscrow: { group: "permanent", abi: "RevenueEscrow" },
  contentStore: { group: "permanent", abi: "ContentStore" },

  packageRegistry: { group: "modules", abi: "PackageRegistry" },
  streamTerms: { group: "modules", abi: "StreamTerms" },
  workRules: { group: "modules", abi: "WorkRules" },
  workDelivery: { group: "modules", abi: "WorkDelivery" },
  renderer: { group: "modules", abi: "Renderer" },
  accounts: { group: "modules", abi: "Accounts" },
  economics: { group: "modules", abi: "EconomicsResolver" },
  statementLog: { group: "modules", abi: "StatementLog" },
  dependencyRegistry: { group: "modules", abi: "DependencyRegistry" },
  entropyModule: { group: "modules", abi: "VrfEntropyModule" },
  feeVault: {
    group: "modules",
    abi: "GovernedVault",
    name: "GovernedVault (fees)",
  },
  museumVault: {
    group: "modules",
    abi: "GovernedVault",
    name: "GovernedVault (museum)",
  },

  englishAuction: { group: "sales", abi: "EnglishAuction" },
  editionAuction: { group: "sales", abi: "UniformEditionAuction" },
  saleStarter: { group: "sales", abi: "SaleStarter" },

  independentRegistry: {
    group: "independent",
    abi: "IndependentStreamRegistry",
  },
  independentEditionAuction: {
    group: "independent",
    abi: "IndependentEditionAuction",
  },
  independent721Deployer: {
    group: "independent",
    abi: "IndependentStreamDeployer",
    name: "IndependentStream721Deployer",
  },
  independentEditionsDeployer: {
    group: "independent",
    abi: "IndependentStreamDeployer",
    name: "IndependentStreamEditionsDeployer",
  },

  accessManager: { group: "governance", abi: "StreamAccessManager" },
  governanceConfigurator: {
    group: "governance",
    abi: "GovernanceConfigurator",
  },
  curationVerifier: { group: "supporting", abi: "Eip712CurationVerifier" },
  assetAllowlist: { group: "supporting", abi: "AssetAllowlist" },
  claimRouter: { group: "supporting", abi: "ClaimRouter" },
  consolidationAdapter: { group: "supporting", abi: "ConsolidationAdapter" },
};

interface GroupedStreamContract {
  readonly key: string;
  readonly address: string;
  readonly name: string;
  readonly abi: string | null;
}

/**
 * Splits an instance's addresses into the groups, in the table's order. A key
 * this file does not know goes to "supporting" without an ABI link, so a new
 * instance never hides a contract.
 */
export function groupStreamContracts(
  addresses: object
): readonly (readonly [
  StreamContractGroup,
  readonly GroupedStreamContract[],
])[] {
  const order = Object.keys(STREAM_CONTRACTS);
  const rows = Object.entries(addresses)
    .filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && /^0x[0-9a-fA-F]{40}$/.test(entry[1])
    )
    .map(([key, address]) => {
      const info = STREAM_CONTRACTS[key];
      return {
        key,
        address,
        group: info?.group ?? ("supporting" as const),
        name: info ? (info.name ?? info.abi) : key,
        abi: info?.abi ?? null,
        rank: info ? order.indexOf(key) : order.length,
      };
    })
    .sort((a, b) => a.rank - b.rank);
  return STREAM_CONTRACT_GROUPS.map(
    (group) =>
      [
        group,
        rows
          .filter((row) => row.group === group)
          .map(({ key, address, name, abi }) => ({ key, address, name, abi })),
      ] as const
  ).filter(([, list]) => list.length > 0);
}
