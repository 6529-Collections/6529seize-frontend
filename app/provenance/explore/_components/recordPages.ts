import type { PublicClient } from "viem";
import type { SubjectSummary } from "@/lib/provenance-core/registry";
import {
  pageCount,
  readRecordPage,
  type RegistryView,
} from "@/lib/provenance-site/explorer";

export interface RecordFilter {
  readonly label: string;
  readonly type: string;
}

export const NO_FILTER: RecordFilter = { label: "", type: "" };

export function filteredRows(rows: readonly SubjectSummary[], filter: RecordFilter) {
  const label = filter.label.trim().normalize().toLowerCase();
  if (!label && !filter.type) return rows;
  return rows.filter(
    (row) =>
      (!filter.type || row.subject.recordType.toLowerCase() === filter.type) &&
      (!label || row.latest?.label.normalize().toLowerCase().includes(label))
  );
}

export interface PageRequest {
  readonly start: number;
  readonly step: 1 | -1;
  readonly filter: RecordFilter;
}

export interface RecordPage {
  readonly page: number;
  readonly rows: readonly SubjectSummary[];
}

// Each click can look ahead through eight pages at the same block. Stop on
// the first page with matches and never scan the registry on a keystroke.
const PAGE_SCAN_LIMIT = 8;

export async function readMatchingPage(
  client: PublicClient,
  view: RegistryView,
  request: PageRequest,
  signal: AbortSignal
): Promise<RecordPage> {
  const total = view.overview.subjectCount;
  const pages = pageCount(total);
  const { start, step, filter } = request;
  const limit = filter.type || filter.label.trim() ? PAGE_SCAN_LIMIT : 1;
  const remaining = step === 1 ? pages - start : start + 1;
  const count = Math.min(remaining, limit);
  let page = start;
  let rows: readonly SubjectSummary[] = [];
  for (let i = 0; i < count && !signal.aborted; i++) {
    page = start + i * step;
    rows = await readRecordPage(
      client,
      view.registry,
      page,
      total,
      view.block.number
    );
    if (filteredRows(rows, filter).length > 0) break;
  }
  return { page, rows };
}
