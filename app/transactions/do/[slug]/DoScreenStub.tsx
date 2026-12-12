import type { DoEntry } from "@/lib/chain-transactions/do/entry";

/** Stands in for the /transactions/do screen until it lands: its props. */
export default function DoScreen({ entry }: { readonly entry: DoEntry }) {
  return <div data-op={entry.op} />;
}
