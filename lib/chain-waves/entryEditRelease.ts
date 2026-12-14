/**
 * Whether the validator release the 6529 Network runs takes SUBMISSION_EDIT.
 * The specification opens entry edits at rule version 17, but no validator
 * release runs them yet. Edit shows only when this is true and the rule
 * version is 17 or later (`chainTakesEdits` in entryEdit.ts). A node without
 * SUBMISSION_EDIT won't draft an edit (422 not_admitted), so nothing is
 * signed; an edit already signed would get 0x0106 UNKNOWN_OP when sent. Set
 * it to true in the change that follows a validator release that runs
 * SUBMISSION_EDIT.
 */
export const SUBMISSION_EDIT_ON_CHAIN: boolean = false;
