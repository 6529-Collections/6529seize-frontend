export type FlowState = "review" | "submission";

export type TxState =
  | "pending"
  | "awaiting_approval"
  | "submitted"
  | "success"
  | "error";

export interface TransferArtwork {
  readonly key: string;
  readonly qty: number;
  readonly title?: string | undefined;
  readonly thumbUrl?: string | undefined;
}

export type TxEntry = {
  id: string;
  originKey: string;
  label: string;
  artworks?: readonly TransferArtwork[];
  state: TxState;
  hash?: `0x${string}` | undefined;
  error?: string | undefined;
};
