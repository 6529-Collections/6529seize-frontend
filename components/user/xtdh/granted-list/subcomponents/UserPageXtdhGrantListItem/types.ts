import type { TokenRange } from "@/components/nft-picker/types";

import type { SupportedChain } from "@/types/nft";
import type { ApiXTdhGrantToken } from "@/generated/models/ApiXTdhGrantToken";

export type TokenPanelState =
  | { type: "all" }
  | { type: "count"; label: string; count: number }
  | { type: "unknown"; label: string };

export interface GrantTokensDisclosureState {
  readonly showInitialLoading: boolean;
  readonly showInitialError: boolean;
  readonly tokenRanges: TokenRange[];
  readonly tokens: ApiXTdhGrantToken[];
  readonly errorMessage: string;
  readonly onRetry: () => void;
  readonly contractAddress: `0x${string}` | null;
  readonly chain: SupportedChain | null;
  readonly grantId: string;
  readonly onEndReached?: (() => void) | undefined;
  readonly isFetchingNextPage: boolean;
}
