import { DropSize, type Drop } from "@/helpers/waves/drop.helpers";

type DropChange = {
  key: string;
  originalValue: unknown;
  optimisticValue: unknown;
  originalHasKey: boolean;
  optimisticHasKey: boolean;
};

const serializeValue = (value: unknown): string => {
  if (value === undefined) {
    return "__undefined__";
  }
  return JSON.stringify(value);
};

const valuesEqual = (left: unknown, right: unknown): boolean => {
  return serializeValue(left) === serializeValue(right);
};

const cloneValue = <T>(value: T): T => {
  if (value === undefined) {
    return value;
  }

  return structuredClone(value);
};

type DropRecord = Drop & Record<string, unknown>;

const toDropRecord = (drop: Drop): DropRecord => drop as DropRecord;

const collectDropChanges = (original: Drop, updated: Drop): DropChange[] => {
  const keys = Array.from(
    new Set([...Object.keys(original), ...Object.keys(updated)])
  );
  const changes: DropChange[] = [];
  const originalRecord = toDropRecord(original);
  const updatedRecord = toDropRecord(updated);

  for (const key of keys) {
    const originalHasKey = Object.hasOwn(original, key);
    const optimisticHasKey = Object.hasOwn(updated, key);
    const originalValue = originalHasKey ? originalRecord[key] : undefined;
    const optimisticValue = optimisticHasKey ? updatedRecord[key] : undefined;

    if (!valuesEqual(originalValue, optimisticValue)) {
      changes.push({
        key,
        originalValue: cloneValue(originalValue),
        optimisticValue: cloneValue(optimisticValue),
        originalHasKey,
        optimisticHasKey,
      });
    }
  }

  return changes;
};

const cloneDrop = (drop: Drop): Drop => cloneValue(drop);

function preserveUnchangedReactions(existing: Drop, updated: Drop): Drop {
  if (
    existing.type === DropSize.FULL &&
    updated.type === DropSize.FULL &&
    valuesEqual(existing.reactions, updated.reactions)
  ) {
    return { ...updated, reactions: existing.reactions };
  }
  return updated;
}

export function applyOptimisticDropUpdate({
  getDrop,
  putDrop,
  update,
}: {
  readonly getDrop: () => Drop | undefined;
  readonly putDrop: (drop: Drop) => void;
  readonly update: (draft: Drop) => Drop | void;
}): { rollback: () => void } | null {
  const existingDrop = getDrop();
  if (!existingDrop) {
    return null;
  }

  const original = cloneDrop(existingDrop);
  const draft = cloneDrop(existingDrop);
  const replacement = update(draft);
  let updated = draft;
  if (replacement !== undefined) updated = replacement;
  const changes = collectDropChanges(original, updated);

  if (changes.length === 0) {
    return null;
  }

  putDrop(preserveUnchangedReactions(existingDrop, updated));

  const rollback = () => {
    const latestDrop = getDrop();
    if (!latestDrop) {
      return;
    }

    const nextDrop = cloneDrop(latestDrop);
    const nextDropRecord = toDropRecord(nextDrop);
    let shouldRollback = false;

    for (const {
      key,
      originalHasKey,
      optimisticHasKey,
      originalValue,
      optimisticValue,
    } of changes) {
      const currentHasKey = Object.hasOwn(nextDrop, key);
      const currentValue = currentHasKey ? nextDropRecord[key] : undefined;

      if (optimisticHasKey) {
        if (!valuesEqual(currentValue, optimisticValue)) {
          continue;
        }
      } else if (currentHasKey) {
        continue;
      }

      if (originalHasKey) {
        nextDropRecord[key] = cloneValue(originalValue);
      } else {
        delete nextDropRecord[key];
      }

      shouldRollback = true;
    }

    if (!shouldRollback) {
      return;
    }

    putDrop(preserveUnchangedReactions(latestDrop, nextDrop));
  };

  return { rollback };
}
