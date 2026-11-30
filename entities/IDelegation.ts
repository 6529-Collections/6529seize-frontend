export interface Delegation {
  block: number;
  from_address: string;
  from_display: string;
  to_address: string;
  to_display: string;
  collection: string;
  use_case: number;
  expiry: number;
  token_id: number;
  all_tokens: boolean;
}
