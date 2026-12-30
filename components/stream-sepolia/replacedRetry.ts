/**
 * A step whose transaction was replaced or dropped by the wallet. The same
 * call may still have gone through (the wallet sent it again at a higher
 * fee), so the step is run once more with a wallet that only reads: every
 * step reads the chain first and sends only what is missing. If it finishes
 * without sending, the run carries on. If it has to send or sign again, the
 * first error is shown, and "Continue" checks the chain again.
 */
export async function runAfterReplacement<T>(args: {
  /** Runs the step; `canSend` false gives it a wallet whose every prompt throws `error`. */
  readonly run: (canSend: boolean) => Promise<T>;
  readonly isReplaced: (error: unknown) => boolean;
}): Promise<T> {
  try {
    return await args.run(true);
  } catch (error) {
    if (!args.isReplaced(error)) throw error;
    try {
      return await args.run(false);
    } catch {
      throw error;
    }
  }
}
