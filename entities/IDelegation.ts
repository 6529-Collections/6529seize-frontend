export interface Consolidation {
  consolidation_display: string;
  primary: string;
  wallets: string[];
}

export interface WalletConsolidation {
  block: number;
  wallet1: string;
  wallet1_display: string;
  wallet2: string;
  wallet2_display: string;
  confirmed: boolean;
}
