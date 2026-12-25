/**
 * Editing a Meme card entry in its first 15 minutes. Off until the API
 * serves the edit itself (`updateCompetitionEntryContent`, a PUT to the
 * entry's `/content`): while off, no Edit control, edit window or edit form
 * shows anywhere. Turn it on here once that route is live.
 */
export const isEntryEditEnabled = (): boolean => false;
