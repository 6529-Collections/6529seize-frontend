import { isContractRefusal } from "@/lib/stream/createErrors";

/** What the step list needs of a step: its ID and, for independent work, its group. */
interface ListedStep {
  readonly id: string;
  readonly group?: string | undefined;
}

export type StepListResult<S extends ListedStep> =
  | { readonly status: "finished" }
  /** A failure every step would share, or one outside any group: the run stopped there. */
  | { readonly status: "stopped"; readonly step: S; readonly error: unknown }
  /** Some groups failed on a contract's refusal; every other step ran. The first failure is reported. */
  | { readonly status: "partial"; readonly step: S; readonly error: unknown };

/**
 * Runs steps in order, skipping those already done. A step without a group
 * stops the run when it fails. Within a group, a contract's refusal leaves the
 * rest of that group waiting and the run goes on with the next group; a
 * failure every step would share (a wallet rejection, the wrong network, a
 * send that never reached a contract) stops the run.
 */
export async function runStepList<S extends ListedStep>(
  steps: readonly S[],
  hooks: {
    readonly isDone: (step: S) => boolean;
    readonly run: (step: S) => Promise<boolean | void>;
    readonly onStart?: ((step: S) => void) | undefined;
    readonly onDone: (step: S, sent: boolean) => void;
    readonly onFail: (step: S, error: unknown) => void;
  }
): Promise<StepListResult<S>> {
  const broken = new Set<string>();
  let first: { step: S; error: unknown } | null = null;
  for (const step of steps) {
    if (hooks.isDone(step)) continue;
    if (step.group !== undefined && broken.has(step.group)) continue;
    hooks.onStart?.(step);
    try {
      const sent = await hooks.run(step);
      hooks.onDone(step, sent !== false);
    } catch (error) {
      hooks.onFail(step, error);
      if (step.group === undefined || !isContractRefusal(error)) return { status: "stopped", step, error };
      broken.add(step.group);
      first ??= { step, error };
    }
  }
  return first ? { status: "partial", ...first } : { status: "finished" };
}
