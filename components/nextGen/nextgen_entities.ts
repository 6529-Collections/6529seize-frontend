import type { ApiNextgenMerkleRoot } from "@/generated/models/ApiNextgenMerkleRoot";
import type { ApiNextgenWalletProof } from "@/generated/models/ApiNextgenWalletProof";

export interface Info {
  name: string;
  artist: string;
  description: string;
  website: string;
  licence: string;
  base_uri: string;
}

export interface LibraryScript {
  library: string;
  dependency_script: string;
  script: string[];
}

export interface AdditionalData {
  artist_address: string;
  max_purchases: number;
  circulation_supply: number;
  total_supply: number;
  final_supply_after_mint: number;
  randomizer: string;
}

export interface MintingDetails {
  mint_cost: number;
  end_mint_cost: number;
  rate: number;
  time_period: number;
  sales_option: number;
  del_address: string;
}

export interface PhaseTimes {
  allowlist_start_time: number;
  allowlist_end_time: number;
  merkle_root: string;
  public_start_time: number;
  public_end_time: number;
  al_status: Status;
  public_status: Status;
}

export interface TokensPerAddress {
  airdrop: number;
  allowlist: number;
  public: number;
  total: number;
}

export type CollectionWithMerkle = Omit<ApiNextgenMerkleRoot, "merkle_tree">;

export type ProofResponse = Pick<
  ApiNextgenWalletProof,
  "keccak" | "info" | "proof" | "spots"
>;

export enum Status {
  UPCOMING = "UPCOMING",
  LIVE = "LIVE",
  COMPLETE = "COMPLETE",
  UNAVAILABLE = "UNAVAILABLE",
}
