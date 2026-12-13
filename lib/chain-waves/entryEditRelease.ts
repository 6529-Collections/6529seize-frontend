/**
 * Whether the validator release the 6529 Network runs takes SUBMISSION_EDIT.
 * The specification opens entry edits at rule version 17. This is true from
 * the change that follows the validator release that runs them: Edit shows
 * when it is true and the rule version is 17 or later (`chainTakesEdits` in
 * entryEdit.ts). A node without SUBMISSION_EDIT won't draft an edit (422
 * not_admitted), so nothing is signed; an edit already signed would get
 * 0x0106 UNKNOWN_OP when sent. Setting it to false takes Edit away again.
 */
export const SUBMISSION_EDIT_ON_CHAIN: boolean = true;
