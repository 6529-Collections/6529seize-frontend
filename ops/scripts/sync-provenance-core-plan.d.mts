// Types for sync-provenance-core-plan.mjs, for its tests.

export interface CopyPlan {
  readonly mainEntry: string | undefined;
  readonly files: string[];
  readonly skipped: string[];
  readonly missing: string[];
  /** The optional entry points copied as well, as "exports" keys. */
  readonly included: string[];
  /** Requested keys that name no optional entry point built from a file in src/. */
  readonly unresolved: string[];
}

export function srcOf(entry: unknown): string | undefined;

export function exportKey(name: string): string;

export function planCopy(input: {
  readonly tree: readonly string[];
  readonly exportsMap: Record<string, unknown>;
  readonly read: (file: string) => string;
  readonly include?: readonly string[];
}): CopyPlan;

export function stripJsSuffix(text: string): string;
