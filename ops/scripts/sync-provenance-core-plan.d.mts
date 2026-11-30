// Types for sync-provenance-core-plan.mjs, for its tests.

export interface CopyPlan {
  readonly mainEntry: string | undefined;
  readonly files: string[];
  readonly skipped: string[];
  readonly missing: string[];
}

export function srcOf(entry: unknown): string | undefined;

export function planCopy(input: {
  readonly tree: readonly string[];
  readonly exportsMap: Record<string, unknown>;
  readonly read: (file: string) => string;
}): CopyPlan;

export function stripJsSuffix(text: string): string;
