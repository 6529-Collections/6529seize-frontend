/**
 * The contract ABIs the pages call, from the current instance (r10). Each
 * instance has a generated folder (`generated/<instance>/`, written by
 * scripts/stream/sync-stream-abis.cjs); older instances keep only their
 * addresses there. r9 is read with these ABIs: for every function and event in
 * the sync script's ABI_ALLOW, the ABIs at r9's source commit carry the same
 * signature as r10's. r10 changed names that are signed or hashed, which live in each
 * instance's `naming`, not in the ABIs.
 */
export { accountsAbi } from "./generated/r10/Accounts";
export { contentStoreAbi } from "./generated/r10/ContentStore";
export { economicsAbi } from "./generated/r10/EconomicsResolver";
export { englishAuctionAbi } from "./generated/r10/EnglishAuction";
export { independentEditionAuctionAbi } from "./generated/r10/IndependentEditionAuction";
export { independentDeployerAbi } from "./generated/r10/IndependentStreamDeployer";
export { independentRegistryAbi } from "./generated/r10/IndependentStreamRegistry";
export { saleStarterAbi } from "./generated/r10/SaleStarter";
export { splitLedgerAbi } from "./generated/r10/SplitLedger";
export { streamAbi } from "./generated/r10/Stream6529";
export { streamEditionsAbi } from "./generated/r10/StreamEditions6529";
export { workFactsAbi } from "./generated/r10/StreamWorkFacts6529";
export { editionAuctionAbi } from "./generated/r10/UniformEditionAuction";
export { packageRegistryAbi } from "./generated/r10/PackageRegistry";
export { openGateAbi } from "./generated/r10/SepoliaOpenGate";
export { assetAllowlistAbi } from "./generated/r10/AssetAllowlist";
export { revenueEscrowAbi } from "./generated/r10/RevenueEscrow";
export { workRulesAbi } from "./generated/r10/WorkRules";
export { accessManagerAbi } from "./generated/r10/StreamAccessManager";
export { consolidationAdapterAbi } from "./generated/r10/ConsolidationAdapter";
export { governedVaultAbi } from "./generated/r10/GovernedVault";
export { streamDirectoryAbi } from "./generated/r10/StreamDirectory6529";
