import type { SupportedLocale } from "@/i18n/locales";
import type { InBlockWrite } from "@/lib/chain-waves/inBlockWords";
import type { ChainWriteProgress } from "./chainWriteProgress";

const NO_PROGRESS: ChainWriteProgress = {
  stage: () => undefined,
  done: () => undefined,
  unchanged: () => undefined,
  stop: () => undefined,
};

/**
 * A write's progress toast. Its words load with the first write, not with
 * the page; when they can't load the write goes ahead without them.
 */
async function loadWriteProgress(
  locale: SupportedLocale,
  write: InBlockWrite
): Promise<ChainWriteProgress> {
  try {
    const { startChainWriteProgress } = await import("./chainWriteProgress");
    return startChainWriteProgress(locale, write);
  } catch {
    return NO_PROGRESS;
  }
}

/**
 * Runs one waves write with its progress toast: `run` gets the stage
 * callback to pass its writer, and the toast says the write is in once
 * `run` resolves (or as `done` says, from its result). A write that stops
 * takes the toast away; the caller says why. The toast never decides the
 * write: a step that fails to show is skipped, and a write that went in
 * stays in when its toast fails (which then goes, so no step stays up).
 */
export async function withWriteProgress<T>(
  locale: SupportedLocale,
  write: InBlockWrite,
  run: (onStage: (stage: string) => void) => Promise<T>,
  done: (progress: ChainWriteProgress, result: T) => void = (progress) =>
    progress.done()
): Promise<T> {
  const progress = await loadWriteProgress(locale, write);
  const stopToast = () => {
    try {
      progress.stop();
    } catch {
      // Nothing more to take away.
    }
  };
  const onStage = (stage: string) => {
    try {
      progress.stage(stage);
    } catch {
      // The write goes on without that step's line.
    }
  };
  let result: T;
  try {
    result = await run(onStage);
  } catch (error) {
    stopToast();
    throw error;
  }
  // The write is in: its toast never turns that into a failure.
  try {
    done(progress, result);
  } catch {
    // No done toast: the last step's line goes with it.
    stopToast();
  }
  return result;
}
