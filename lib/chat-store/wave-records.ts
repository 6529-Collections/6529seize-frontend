import type { Drop } from "@/helpers/waves/drop.helpers";

import {
  compareOrderEntries,
  comparePlaceholderEntries,
  type OrderEntry,
  type PlaceholderEntry,
} from "./order";
import { SortedIndex } from "./sorted-index";

export interface WaveRecords {
  readonly records: Map<string, Drop>;
  readonly reactionVersions: Map<string, number>;
  readonly entries: Map<string, OrderEntry>;
  readonly order: SortedIndex<OrderEntry>;
  readonly placeholderEntries: Map<string, PlaceholderEntry>;
  readonly placeholders: SortedIndex<PlaceholderEntry>;
  /** Accepted records by serial number; a serial belongs to one record. */
  readonly serials: Map<number, string>;
  /** Client IDs of pending sends still shown as their own row. */
  readonly pending: Set<string>;
  version: number;
  snapshot: Drop[] | null;
}

export const createWaveRecords = (): WaveRecords => ({
  records: new Map(),
  reactionVersions: new Map(),
  entries: new Map(),
  order: new SortedIndex(compareOrderEntries),
  placeholderEntries: new Map(),
  placeholders: new SortedIndex(comparePlaceholderEntries),
  serials: new Map(),
  pending: new Set(),
  version: 0,
  snapshot: null,
});
