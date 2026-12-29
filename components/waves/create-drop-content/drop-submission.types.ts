import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiDrop } from "@/generated/models/ApiDrop";

/** What a composer's onError tells the code that sent its drop. */
export interface DropErrorReport {
  /**
   * The composer put the failed draft back, for the author to send again.
   * Call it before onError returns.
   */
  readonly draftRestored: () => void;
}

export interface DropMutationBody {
  readonly drop: ApiCreateDropRequest;
  readonly dropId: string | null;
  /** Read after any guidelines or wallet prompt, when the GIF is accepted. */
  readonly hasUnsentReplyText?: () => boolean;
  readonly onSuccess?: (() => void) | undefined;
  readonly onError?:
    | ((error: unknown, report?: DropErrorReport) => boolean | void)
    | undefined;
  /**
   * The sender waits for submitDrop's answer and keeps its draft when it is
   * false, so a refusal needn't say the draft is gone.
   */
  readonly keepsDraftWhenRefused?: boolean | undefined;
}

export interface SlowModeChatReservation {
  readonly id: number;
  readonly waveId: string;
  readonly cooldownMs: number;
}

export interface QueuedDropMutationBody extends DropMutationBody {
  readonly slowModeChatReservation?: SlowModeChatReservation | undefined;
  readonly nativeEntrySubmit?:
    | ((drop: ApiCreateDropRequest) => Promise<ApiDrop>)
    | undefined;
}

export interface SlowModeChatWaveState {
  pendingReservationId: number | null;
  cooldownUntil: number | null;
  cooldownMs: number | null;
}
