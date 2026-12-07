/**
 * Editing a Meme card entry in its first 15 minutes. On: the API serves the
 * edit itself (`updateCompetitionEntryContent`, a PUT to the entry's
 * `/content`). Set this to false to hide editing again; while off, no Edit
 * control, edit window or edit form shows anywhere.
 */
export const isEntryEditEnabled = (): boolean => true;
