/**
 * The server accepted the edit, but its saved drop couldn't be read back.
 * Tagged so the form never reads it as a refusal ("nothing was saved").
 */
export class CompetitionEntryReadBackError extends Error {
  constructor(readonly readError: unknown) {
    super("The saved entry couldn't be read back");
    this.name = "CompetitionEntryReadBackError";
  }
}
