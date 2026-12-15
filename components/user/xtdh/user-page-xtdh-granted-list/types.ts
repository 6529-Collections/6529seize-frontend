export type GrantedFilterStatus =
  | "ALL"
  | "PENDING"
  | "FAILED"
  | "DISABLED"
  | "GRANTED";

export type GrantedFilterStatuses = readonly GrantedFilterStatus[];

export type GrantedSortField =
  | "created_at"
  | "valid_from"
  | "valid_to"
  | "tdh_rate";
