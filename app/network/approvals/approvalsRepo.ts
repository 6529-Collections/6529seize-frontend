/**
 * The public address of the 6529 Approvals source repository, or `null` while
 * the source is not public.
 *
 * While it is `null`, `/network/approvals` shows no GitHub link: it says that
 * the source is not public and asks for feedback in a wave. Set to the
 * repository URL, without a trailing slash, it shows the source link and the
 * "Help review it" section.
 *
 * The repository pins the source for the Sepolia v2 address on this page
 * in docs/deployments.md. The Apache build on main has a different hash.
 * Keep `STUDY.md`, `REVIEWING.md`, `TESTING.md` and `SECURITY.md` on main. The
 * page links to those four files on `main`, and to the issue tracker of the
 * repository. `docs/security/reviews.md` on `main` must also list the review of
 * version 2: with the URL set, the page says that the reviews are public and
 * that this version was reviewed once.
 *
 * A test pins this value. Change that test in the same commit that changes
 * the URL.
 */
export const APPROVALS_REPO_URL: string | null =
  "https://github.com/6529-Collections/6529-approvals";
