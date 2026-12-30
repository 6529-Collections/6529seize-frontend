/** The gateway can return the name or the number from GroupPredicateMode. */
export function groupPredicateMode(
  value: unknown
): "list_only" | "all_clauses" | null {
  const mode = typeof value === "string" ? value.toLowerCase() : value;
  if (mode === 1 || mode === "list_only") return "list_only";
  if (mode === 2 || mode === "all_clauses") return "all_clauses";
  return null;
}
