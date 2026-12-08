import reference from "../../content/reference.json";

/**
 * The endpoint reference: which operations of the root `openapi.yaml` get a
 * page, under which chapter, in sidebar order. The list lives in
 * `content/reference.json` so `scripts/check.mjs` can read it without a
 * TypeScript loader. Method, path, parameters and schemas always come from
 * the contract; only the chapter, page slug and title are written by hand.
 */
export interface ReferenceOperation {
  /** The contract's `operationId`; the build fails if it disappears. */
  operationId: string;
  /** URL segment under `/reference/<chapter>/`. Keep it when retitling. */
  slug: string;
  /** Page and sidebar title. */
  title: string;
}

export interface ReferenceChapter {
  /** URL segment under `/reference/`. */
  slug: string;
  title: string;
  operations: ReferenceOperation[];
}

export const REFERENCE_CHAPTERS: ReferenceChapter[] = reference.chapters;
