/**
 * The public address of the 6529 Approvals source repository, or `null` while
 * the source is not public.
 *
 * While it is `null`, `/network/approvals` shows no GitHub link: it says that
 * the source is not public and asks for feedback in a wave. Set it to the
 * repository URL, without a trailing slash, to show the links and the
 * "Help review it" section. The study guide, the review guide, the testing
 * guide and the security policy are read from the `main` branch of that
 * repository, and issues from its issue tracker.
 */
export const APPROVALS_REPO_URL: string | null = null;
