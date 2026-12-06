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
 * takes the toast away; the caller says why.
 */
export async function withWriteProgress<T>(
  locale: SupportedLocale,
  write: InBlockWrite,
  run: (onStage: (stage: string) => void) => Promise<T>,
  done: (progress: ChainWriteProgress, result: T) => void = (progress) =>
    progress.done()
): Promise<T> {
  const progress = await loadWriteProgress(locale, write);
  try {
    const result = await run(progress.stage);
    done(progress, result);
    return result;
  } catch (error) {
    progress.stop();
    throw error;
  }
}
