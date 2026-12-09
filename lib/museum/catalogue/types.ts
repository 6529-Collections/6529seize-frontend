import type { Hex } from "viem";
import type { OnchainImageDerivative } from "@/lib/museum/onchain/media";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";

/**
 * The 6529 Network Museum as the catalogue model's ten kinds, computed from
 * the verified records of the 6529 Provenance registry. Pages read only this
 * shape; nothing here holds copy. A field is null or empty when the records
 * do not establish it, and a page then shows nothing for it.
 */

/** Public status of a work or an acquisition, computed from its records. */
export type CatalogueStatus = "inCollection" | "coming" | "proposed";

/** Outcome of a decision, computed from its API-status observation. */
export type DecisionOutcome = "adopted" | "notAdopted" | "open";

/** How an acquisition came to the Museum. */
export type AcquisitionPath =
  | "gift"
  | "communityPurchase"
  | "memeCardFunding"
  | "openCall";

/** Where a record sits on the registry: shown in every page's Record block. */
export interface RecordProof {
  readonly subjectId: Hex;
  /** The registry's record type literal, such as `PRV_ENTITY`. */
  readonly recordType: string | null;
  readonly kind: string | null;
  /** Number of versions the subject has, deleted ones included. */
  readonly versionCount: number;
  /**
   * The number of the version the page shows: the newest one not deleted,
   * so it is below `versionCount` when a later version was deleted.
   */
  readonly version: number | null;
  /** Registry sequence of the current version. */
  readonly sequence: number;
  readonly releaseId: number | null;
  /** Digest of the payload as the chain records it, recomputed by the server. */
  readonly digest: Hex | null;
  readonly cid: string | null;
  /** Transaction that wrote the current version, when the registry reports it. */
  readonly transactionHash: Hex | null;
  readonly blockNumber: number | null;
}

/** An image the browser fetches by CID and checks against its SHA-256. */
export interface CatalogueImage {
  readonly key: string;
  readonly altText: string;
  /** Smallest first. */
  readonly derivatives: readonly OnchainImageDerivative[];
  /** Width / height of the largest derivative; null when unknown. */
  readonly aspectRatio: number | null;
}

/**
 * The token's own source media, played on the work page: a video (sound off
 * until the visitor turns it on) or an HTML work in a sandboxed frame. The
 * address is https on a host the site's CSP allows for media and frames.
 */
export interface CataloguePlayable {
  readonly kind: "video" | "html";
  readonly src: string;
  /** The recorded media type, such as `video/mp4` or `text/html`. */
  readonly mediaType: string | null;
}

/**
 * A work shown as a still that is the first frame of a flashing animation.
 * The still comes first. The animation plays only when the work's records
 * allow it, under the rules they set, from bytes the browser checks.
 */
export interface CatalogueAnimation {
  /** Frames in the animation; the still is the first. */
  readonly frameCount: number;
  /** The animation and its rules; null when the records hold it back. */
  readonly playback: CataloguePlayback | null;
}

export interface CataloguePlayback {
  /** The token's file, fetched by CID and checked against its size and SHA-256. */
  readonly file: OnchainImageDerivative;
  readonly mediaType: string;
  /** What the animation shows, from its media record; else the still's alt text. */
  readonly altText: string;
  /** Shown beside the play control before it is used. */
  readonly warningText: string;
  /** The play control's accessible name and label. */
  readonly playName: string;
  /** The largest size, in CSS pixels on each side, it plays at. */
  readonly maxCssPx: number;
}

export interface CatalogueLink {
  readonly label: string;
  readonly href: string;
}

/**
 * A record's own account of where one of its facts comes from (its date,
 * its title): the notes its evidence gives, and the sources that evidence
 * names, each with its https address when it has one.
 */
export interface CatalogueEvidenceNote {
  readonly text: string;
  readonly sources: readonly {
    readonly label: string;
    readonly href: string | null;
  }[];
}

/** A dated, sourced fact on an acquisition's route into the Museum. */
export interface PathStep {
  readonly step:
    | "proposed"
    | "voted"
    | "accepted"
    | "authorized"
    | "paid"
    | "minted"
    | "received"
    | "title"
    | "accessioned";
  /** ISO date, when the record gives one. */
  readonly date: string | null;
  /** The decision, sale, mint or transfer that establishes the step. */
  readonly evidence: CatalogueLink | null;
  readonly transactionHash: Hex | null;
  /** The one work the step concerns (a work's selection or payment), when the record names it. */
  readonly work: CatalogueLink | null;
  /** The ether the step moved, in wei, as a decimal string; null when not recorded. */
  readonly amountWei: string | null;
}

/** One who paid toward an acquisition, as its records name them. */
export interface Funder {
  /** The funder's record title, or the account a transfer names. */
  readonly label: string;
  /** The funder's page; null when the funder has none. */
  readonly href: string | null;
  /** The ether the funder's transfers moved, in wei, as a decimal string; null when not recorded. */
  readonly amountWei: string | null;
}

export interface Funding {
  /** Number of people who paid or voted to fund, when recorded. */
  readonly contributors: number | null;
  /** The Meme Card proceeds paid into the Museum Safe, in wei, as a decimal string; null when not recorded. */
  readonly totalWei: string | null;
  /** Price paid for the work(s), in wei, as a decimal string. */
  readonly priceWei: string | null;
  /** Named funders other than the contributors (e.g. a matching donor), with a page or without. */
  readonly funders: readonly Funder[];
  /**
   * What came in toward the price, in wei, as a decimal string: the Meme
   * Card proceeds and every paying transfer, including one from a payer whose
   * record is not available. Null when no amount is recorded.
   */
  readonly fundedWei: string | null;
  /** The Meme Card that funded it, when the path is a Meme Card purchase or an open call. */
  readonly memeCard: CatalogueLink | null;
}

/**
 * The platform project a work or series belongs to, as its record's profile
 * states it (`platform_project`): today an Art Blocks project. The category
 * and the Curated Series are labels in the visitor's words.
 */
export interface CataloguePlatformProject {
  /** The platform, as the record names it: "Art Blocks". */
  readonly platform: string;
  /** The project's contract as a CAIP-10 account ID: `eip155:1:0x…`. */
  readonly contract: string;
  /** The contract's address, lower case. */
  readonly address: Hex;
  readonly chainId: number;
  /** The contract's own name, such as "Art Blocks"; null when not recorded. */
  readonly contractName: string | null;
  /** The project's number on its contract. */
  readonly projectId: number;
  /** The platform's category for the project: "Curated", "Engine"; null when not recorded. */
  readonly category: string | null;
  /** True when the record places the project in the Art Blocks 500 (`art_blocks.ab500`). */
  readonly ab500: boolean;
  /** "Curated Series 1", when the record places the project in one. */
  readonly heritageSeries: string | null;
}

export interface CatalogueWork {
  /** Address segment: `/museum/network/works/{id}`. */
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly artists: readonly CatalogueLink[];
  /** Display date, such as "2021" or "1952"; null when not established. */
  readonly date: string | null;
  /** Where the date comes from, as the record's creation-date evidence says; null when it says nothing. */
  readonly dateNote: CatalogueEvidenceNote | null;
  /** Where the title comes from, as the record's `title_basis` evidence says; null when it says nothing. */
  readonly titleNote: CatalogueEvidenceNote | null;
  /** Medium at the level of the artwork, from the catalogue record. */
  readonly medium: string | null;
  /** "Edition of 500; this work is number 210", as data. */
  readonly edition: {
    readonly size: number | null;
    readonly number: number | null;
  } | null;
  /** Object number, such as `6529NM.2026.001.01`. */
  readonly objectNumber: string | null;
  /** Credit line, ending with the acquisition year. */
  readonly creditLine: string | null;
  /** Copyright line shown under the caption. */
  readonly copyright: string | null;
  readonly status: CatalogueStatus | null;
  readonly acquisition: CatalogueLink | null;
  readonly series: readonly CatalogueLink[];
  readonly decision: CatalogueLink | null;
  readonly path: AcquisitionPath | null;
  /** One line on how it came: data for "Gift, voted for by the 6529 Network; 45 voters took part". */
  readonly pathFact: {
    readonly path: AcquisitionPath;
    /**
     * How the 6529 Network decided on the work's acquisition. A vote on the
     * acquisition itself (for a gift, a gift vote), by its outcome:
     * `voteAdopted`, `voteOpen` (open, or no outcome recorded) or
     * `voteNotAdopted`. Else `advanceApproval`, an adopted preapproval that
     * names the acquisition and, when both dates are known, came before the
     * Museum accepted it. Null when
     * no Network decision does either.
     */
    readonly networkDecision:
      | "voteAdopted"
      | "voteOpen"
      | "voteNotAdopted"
      | "advanceApproval"
      | null;
    /**
     * How many voters took part in that vote, from its Wave status: everyone
     * who voted, not only those for it. Null when not recorded, and always
     * null unless `networkDecision` names a vote. A path line gives it only
     * for an adopted vote.
     */
    readonly voters: number | null;
    readonly contributors: number | null;
  } | null;
  readonly image: CatalogueImage | null;
  /** A live generator page for a generative work, when recorded. */
  readonly liveView: string | null;
  /** The token's video or HTML source, played on the work page; the image stays the card's. */
  readonly playable: CataloguePlayable | null;
  /** The flashing animation the still is the first frame of; played only on the work page. */
  readonly animation: CatalogueAnimation | null;
  /** How a visitor uses the live work, from its presentation manifest; shown under it. */
  readonly liveInstructions: string | null;
  /**
   * True when the work's own record states that an acquisition program
   * selected it and that it is not yet minted (its mint is pending, or no
   * mint and no token is recorded). Such a work with no status word says so.
   */
  readonly selectedUnminted: boolean;
  /** Token: chain, contract, token id, as CAIP-19 and an explorer link. */
  readonly token: {
    readonly caip19: string;
    readonly href: string | null;
  } | null;
  /** The platform project the work belongs to, from its own record. */
  readonly platformProject: CataloguePlatformProject | null;
  /** Label (100-200 words), Markdown; its home is this page. */
  readonly label: CatalogueText | null;
  /** Extended entry, Markdown; its home is this page. */
  readonly extendedEntry: CatalogueText | null;
  readonly technicalNotes: readonly CatalogueText[];
  readonly rights: {
    readonly status: string | null;
    readonly licence: string | null;
    /** The rights record's own terms, as it states them: who holds what, and why. */
    readonly terms: string | null;
  } | null;
  /** Records shown under Record: provenance, custody, condition, rights. */
  readonly records: readonly CatalogueRecordLine[];
  readonly proof: RecordProof;
  readonly subject: OnchainMuseumRecord;
}

/** A public collection's holding of an artist's work, with its source. */
export interface CataloguePublicHolding {
  /** "Institution name, City". */
  readonly institution: string;
  /** The work held, when the source names it. */
  readonly work: string | null;
  /** The source (https). */
  readonly href: string;
}

export interface CatalogueArtist {
  readonly slug: string;
  /** `/museum/network/artists/{slug}` or `/museum/network/organizations/{slug}`. */
  readonly href: string;
  readonly name: string;
  readonly isOrganization: boolean;
  /** "American, born 1972"; null when not recorded. */
  readonly nationalityAndDates: string | null;
  /** Public collections that hold the artist's work, as the artist records state them; A to Z. */
  readonly publicCollections: readonly CataloguePublicHolding[];
  readonly study: CatalogueText | null;
  readonly works: readonly CatalogueWork[];
  readonly series: readonly CatalogueLink[];
  readonly proof: RecordProof;
}

/**
 * A statement signed with an Ethereum key and published as a Museum record:
 * a donor's deed of gift, a purchasing agent's statement. The text and the
 * signature come from the registry record and its IPFS payload; the browser
 * recovers the signer from them (EIP-191) and compares it with `signer`.
 */
export interface CatalogueSignedStatement {
  readonly title: string;
  /**
   * The kind of instrument the record says the statement is: `deed_of_gift`
   * for a deed, `signed_statement` for any other signed statement. A
   * statement in the signature-block shape whose record gives no kind is a
   * deed of gift when its title opens "Deed of Gift". Null otherwise.
   */
  readonly instrument: string | null;
  /** The exact signed text, as the record holds it. */
  readonly message: string;
  readonly signature: `0x${string}`;
  readonly scheme: "eip191";
  /** The address the record says signed it. */
  readonly signer: `0x${string}`;
  /** ENS names the record gives for the signer, primary first. */
  readonly signerNames: readonly string[];
  /** ISO date the statement was signed, when recorded. */
  readonly signedOn: string | null;
  /** Other places the statement is published (a secondary source, never required). */
  readonly publishedAt: readonly CatalogueLink[];
  /** Accession numbers the statement covers, when recorded. */
  readonly lots: readonly string[];
  readonly proof: RecordProof;
}

export interface CatalogueAcquisition {
  readonly slug: string;
  readonly href: string;
  readonly title: string;
  /** Accession number, such as `6529NM.2026.001`. */
  readonly accessionNumber: string | null;
  readonly status: CatalogueStatus | null;
  readonly path: AcquisitionPath | null;
  /** The donor, seller or program that brought the works. */
  readonly source: CatalogueLink | null;
  readonly decisions: readonly CatalogueLink[];
  /**
   * How the 6529 Network decided on this acquisition, as its works' path
   * lines give it:
   * - `voted`: a work's line shows an adopted Network vote on the
   *   acquisition itself or one of its works (a gift vote, an approval or
   *   purchase, a selection) that does not name it as `authority`;
   * - else `advance`: a work's line shows no vote on it at all (adopted,
   *   open or rejected) and shows an adopted Network decision of the stated
   *   kind `governance` that names the acquisition as `authority`, given
   *   before the Museum accepted it when both dates are known. Such a
   *   decision approved such acquisitions in advance and is no vote on this
   *   one itself;
   * - else null: no Network decision, an open or rejected vote even beside
   *   an approval given in advance, or a decision of another kind.
   */
  readonly networkApproval: "voted" | "advance" | null;
  readonly steps: readonly PathStep[];
  readonly funding: Funding | null;
  readonly works: readonly CatalogueWork[];
  readonly artists: readonly CatalogueLink[];
  /** Acquisition essay, source and chronology. */
  readonly texts: readonly CatalogueText[];
  /**
   * How the works came to the Museum: the gift, purchase or acquisition
   * story the records keep for it, wherever the text is filed. Neither in
   * `texts` nor among `records`.
   */
  readonly stories: readonly CatalogueText[];
  /** Signed statements: the deed of gift, a purchasing agent's statement. */
  readonly statements: readonly CatalogueSignedStatement[];
  readonly records: readonly CatalogueRecordLine[];
  /**
   * ISO date of the first accession step; when there is none, or it has no
   * date, the date of the last step.
   */
  readonly date: string | null;
  /**
   * The date the acquisition's card and page show; null when neither the
   * records nor the steps give one, and `date` is shown as it is.
   */
  readonly entry: CollectionEntry | null;
  readonly proof: RecordProof;
}

/**
 * One date meaning for an acquisition: the day the Museum received its
 * works (`entered`), or, for a lot the Museum does not hold yet, the day it
 * was decided (`decided`). Read from the curated acquisition record's
 * `ext.6529networkmuseum.profile.collection_entry`: `status` `entered` with
 * `entered_on`, the UTC day of the lot's last custody receipt, or
 * `not_entered` with `decided_on`. Until a record carries it, the steps
 * give it: the last receipt of a lot in the Collection, else the first
 * decision of one coming or proposed.
 */
export interface CollectionEntry {
  readonly kind: "entered" | "decided";
  /** The UTC day, `YYYY-MM-DD`. */
  readonly date: string;
}

export interface CatalogueSeries {
  readonly slug: string;
  readonly href: string;
  readonly title: string;
  readonly artists: readonly CatalogueLink[];
  readonly essay: CatalogueText | null;
  readonly works: readonly CatalogueWork[];
  /** The platform project the series is, from the series' own record. */
  readonly platformProject: CataloguePlatformProject | null;
  readonly proof: RecordProof;
}

export interface CatalogueDecision {
  /** Address segment: the Wave decision number when known, else the record's id. */
  readonly id: string;
  readonly href: string;
  readonly title: string;
  /**
   * False when nothing gives the decision a title (no title of its own, no
   * acquisition, policy or work it names): `title` is then its identifier,
   * and pages name it by its date instead.
   */
  readonly titled: boolean;
  /**
   * True when `title` is the decision's own, from its record (a release
   * titles a decision through its on-chain label): it names the decision
   * itself, so pages show it without the kind in front.
   */
  readonly ownTitle: boolean;
  readonly type:
    | "giftAcceptance"
    | "purchase"
    | "selection"
    | "accession"
    | "policyAdoption"
    | "grantAward"
    | "governance"
    | "approval"
    | "correction"
    | "amendment";
  /**
   * Who decided: the Network in a Wave vote (`GOV-<serial>`, TDH-weighted
   * voting, or a Wave observation), or the Museum itself (formal acceptance,
   * acquisition approval, accession).
   */
  readonly decidedBy: "network" | "museum";
  readonly outcome: DecisionOutcome | null;
  /**
   * For a Museum decision, true when its record states an act (accepted,
   * approved, accessioned, selected) or no outcome; false for a refusal, an
   * open decision or an outcome the site doesn't know. Always true for a
   * Network vote.
   */
  readonly museumActed: boolean;
  /** ISO date of the decision. */
  readonly date: string | null;
  /** Number of voters, from the API-status observation. */
  readonly voters: number | null;
  /** The Wave drop, when recorded. */
  readonly wave: CatalogueLink | null;
  /** What was decided, in the decision record's own words (`body.text`). */
  readonly statement: string | null;
  /** The one-line summary its Museum record gives (`ext.6529networkmuseum.summary`), for lists. */
  readonly summary: string | null;
  /** The works a selection names, each to its page; empty for other decisions. */
  readonly works: readonly CatalogueLink[];
  /** Proposal text as decided; its home is this page. */
  readonly text: CatalogueText | null;
  readonly acquisitions: readonly CatalogueLink[];
  readonly policies: readonly CatalogueLink[];
  /** The Wave vote, voter by voter, as read back from the Wave; null when no record gives it. */
  readonly tally: CatalogueTally | null;
  readonly proof: RecordProof;
}

/** One voter's vote in a Wave vote, as the Wave counted it at its decision. */
export interface CatalogueVote {
  /** The voter's 6529.io profile, as read; null when the record gives none. */
  readonly profileId: string | null;
  /** The profile's handle when the Wave was read; null when it has none. */
  readonly handle: string | null;
  /** The profile's primary wallet when the Wave was read. */
  readonly wallet: string | null;
  /** `withdrawn`: the vote was set back to 0 before the time lock began, so it counts 0. */
  readonly direction: "for" | "against" | "withdrawn";
  /** Whole TDH the Wave counted for the vote at its decision. */
  readonly counted: number;
  /** TDH of the vote as last set before the decision; 0 for a withdrawn vote. */
  readonly cast: number;
  /** ISO time the voter last set the vote. */
  readonly lastVotedAt: string | null;
}

/**
 * A Wave vote voter by voter, from the read-back the Museum records beside
 * the decision. `tdhFor` and `tdhAgainst` are the sums of `votes`; the Wave
 * stores its own total apart from that list.
 */
export interface CatalogueTally {
  /** ISO time the proposal was posted in the Wave. */
  readonly proposedAt: string | null;
  /** ISO time the Wave decided; null when it had not decided when read. */
  readonly decidedAt: string | null;
  readonly votingOpen: boolean;
  /** ISO time the Museum read the Wave. */
  readonly readAt: string;
  /** The Wave's count of voters whose vote counted more than 0 TDH. */
  readonly voters: number;
  readonly tdhFor: number;
  readonly tdhAgainst: number;
  /** The total the Wave stores for the vote, apart from its list of votes. */
  readonly storedTotal: number;
  /** `tdhFor - tdhAgainst - storedTotal`: 0 when the list and the stored total agree. */
  readonly listMinusStored: number;
  /**
   * The span before the decision over which the Wave averages each vote, in
   * milliseconds, so a vote set late counts in part; null when none is recorded.
   */
  readonly timeLockMs: number | null;
  /**
   * An approval Wave's rule: it adopts a proposal when the vote, for less
   * against, reaches `tdh` and holds it for `holdMs` milliseconds. Null for
   * a ranking Wave, or when the record does not give both figures.
   */
  readonly threshold: {
    readonly tdh: number;
    readonly holdMs: number;
  } | null;
  /** Largest counted vote first. */
  readonly votes: readonly CatalogueVote[];
  readonly proof: RecordProof;
}

export interface CataloguePolicy {
  readonly slug: string;
  readonly href: string;
  readonly title: string;
  readonly text: CatalogueText;
  readonly adoptedBy: CatalogueLink | null;
  readonly proof: RecordProof;
}

export interface CatalogueEssay {
  readonly slug: string;
  readonly href: string;
  readonly title: string;
  readonly text: CatalogueText;
  readonly about: readonly CatalogueLink[];
  readonly proof: RecordProof;
}

/**
 * What a text filed under About is: the founding note, a statement, a
 * standard the Museum wrote, an outside standard it adopted, or a report
 * that measures the records of one acquisition against the standards.
 */
export type AboutTextClass =
  | "foundingNote"
  | "institutionalStatement"
  | "museumStandard"
  | "adoptedStandard"
  | "report";

/**
 * A text on how the Museum works, filed under About (`about_museum`): its
 * founding note, institutional statements and standards. Not an essay,
 * which is the Museum's writing about art.
 */
export interface CatalogueAboutText {
  readonly slug: string;
  /** `/museum/network/about/{slug}`. */
  readonly href: string;
  readonly title: string;
  readonly documentClass: AboutTextClass;
  readonly text: CatalogueText;
  readonly proof: RecordProof;
}

/**
 * The section of the Essays page a text belongs to, as its record names it
 * (`ext.6529networkmuseum.essay_section`): why works are in the Collection,
 * a guide, or research on other institutions.
 */
export type EssaySection = "collection" | "guide" | "research";

export interface CatalogueText {
  readonly title: string;
  /** Verified Markdown, exactly as published on chain. */
  readonly markdown: string;
  readonly kind: string | null;
  /** ISO date published, when recorded. */
  readonly published: string | null;
  /** The text's path in the Museum's repository, for resolving its relative links. */
  readonly path: string | null;
  /** The Essays page section its record names; null when it names none. */
  readonly essaySection: EssaySection | null;
  /** The one-line summary its record gives (`ext.6529networkmuseum.summary`), for lists. */
  readonly summary: string | null;
  readonly proof: RecordProof;
}

/** One line in a page's Record block: a provenance, custody or condition record. */
export interface CatalogueRecordLine {
  readonly label: string;
  /**
   * What the record is, for its label: a rights statement, a payment, a
   * transfer or mint, another event, or a report kept as a text.
   */
  readonly kind: "rights" | "payment" | "transfer" | "mint" | "event" | "other";
  readonly date: string | null;
  readonly proof: RecordProof;
  /**
   * A report, dossier or finding aid kept as a record (accession certificate,
   * condition review, source chronology): shown collapsed under Record.
   */
  readonly text: CatalogueText | null;
}

/**
 * A vocabulary term or authority record a record names: a Getty AAT term, a
 * Getty ULAN or Wikidata ID.
 */
export interface CatalogueTerm {
  readonly uri: string;
  /** The ID within its vocabulary: `300266042`, `500372881`, `Q372899`. */
  readonly id: string;
  /** The vocabulary's preferred English label, when the site holds it. */
  readonly label: string | null;
  /** The authority's own web page for the term. */
  readonly href: string;
}

/** One row of a page's authorities and classifications, in display order. */
export interface CatalogueStandardsRow {
  readonly key:
    | "ulan"
    | "wikidata"
    | "objectType"
    | "medium"
    | "technique"
    | "role"
    | "classification";
  readonly terms: readonly CatalogueTerm[];
}

/** One verified record version, as the standards exporters read it. */
export interface StandardsRecord {
  readonly subjectId: Hex;
  readonly version: number;
  /** The verified payload without `ext`, the institution's own fields, which no exporter reads. */
  readonly payload: Record<string, unknown>;
  readonly cid: string | null;
  readonly contentHash: {
    readonly algorithm: number;
    readonly digest: Hex;
  } | null;
  readonly publisher: Hex | null;
  /** Block time of the version's publication, in seconds. */
  readonly publishedAt: number | null;
}

/**
 * What the exporters need to write a subject's record in a museum standard:
 * plain JSON, so a client component can run them in the browser.
 */
export interface StandardsInput {
  readonly subjectId: Hex;
  /** The record's local ID, for file names: `6529NM-W-0001`. */
  readonly localId: string;
  /** `work` for a work; other subjects get Linked Art only. */
  readonly subjectKind: "work" | "other";
  /** The registry as a CAIP-10 account ID. */
  readonly registry: string;
  /** The page's address, without host: a work's manifest is served under it. */
  readonly href: string;
  /** The subject's records and those it names or that name it. */
  readonly records: readonly StandardsRecord[];
  /** Pixel sizes of the images the records name, from the verified presentation manifests. */
  readonly imageSizes: readonly {
    readonly cid: string;
    readonly width: number;
    readonly height: number;
  }[];
  /** Subjects whose IIIF manifest shows the work: the work, then files that document it. */
  readonly iiifSubjects: readonly Hex[];
}

/** A subject in museum standards: authorities, classifications and an EDTF date. */
export interface CatalogueStandards {
  readonly rows: readonly CatalogueStandardsRow[];
  /** The EDTF date the record gives (`body.date`), as stored. */
  readonly date: string | null;
  readonly input: StandardsInput;
}

export interface CatalogueCounts {
  readonly works: number;
  readonly worksInCollection: number;
  readonly worksComing: number;
  readonly artists: number;
  readonly acquisitions: number;
  readonly decisions: number;
  readonly texts: number;
  readonly records: number;
}

/** Where the page was computed from: shown on the home page and in every footer. */
export interface CatalogueSource {
  /** `chain` for Sepolia reads; `fixture` in tests and local captures. */
  readonly source: "chain" | "fixture";
  readonly chainId: number;
  readonly registryAddress: Hex | null;
  readonly blockNumber: number | null;
  /** The hash of that block; null for a saved fixture. */
  readonly blockHash: Hex | null;
  readonly blockTimestamp: number | null;
  readonly records: number;
  readonly verified: number;
  readonly releases: number;
  /** Releases the registry has opened and not yet sealed, by ID. */
  readonly openReleases: readonly number[];
  /** ISO time the snapshot was read. */
  readonly loadedAt: string;
  /**
   * The Ethereum account that holds the Museum's tokens (its Safe): the
   * custody account most work records name, checksummed. Null when none does.
   */
  readonly custodyAccount: string | null;
}

export interface Catalogue {
  readonly source: CatalogueSource;
  readonly counts: CatalogueCounts;
  readonly works: readonly CatalogueWork[];
  readonly artists: readonly CatalogueArtist[];
  readonly acquisitions: readonly CatalogueAcquisition[];
  readonly series: readonly CatalogueSeries[];
  readonly decisions: readonly CatalogueDecision[];
  readonly policies: readonly CataloguePolicy[];
  readonly essays: readonly CatalogueEssay[];
  /** Texts on how the Museum works, filed under About. */
  readonly aboutTexts: readonly CatalogueAboutText[];
  /** Every signed statement, for the home page's on-chain story. */
  readonly statements: readonly CatalogueSignedStatement[];
  /** Old address (no host, no trailing slash) to its new home. */
  readonly redirects: ReadonlyMap<string, string>;
  readonly view: OnchainMuseumView;
  workById(id: string): CatalogueWork | null;
  artistBySlug(slug: string): CatalogueArtist | null;
  organizationBySlug(slug: string): CatalogueArtist | null;
  acquisitionBySlug(slug: string): CatalogueAcquisition | null;
  seriesBySlug(slug: string): CatalogueSeries | null;
  decisionById(id: string): CatalogueDecision | null;
  policyBySlug(slug: string): CataloguePolicy | null;
  essayBySlug(slug: string): CatalogueEssay | null;
  aboutTextBySlug(slug: string): CatalogueAboutText | null;
  /**
   * The subject in museum standards, for the page at `href`; null when the
   * subject has no verified record.
   */
  standardsFor(subjectId: Hex, href: string): CatalogueStandards | null;
  /** The kind page for any verified subject, for the old record addresses. */
  hrefForSubject(subjectId: Hex): string | null;
  /**
   * The page that shows a text, by its path in the Museum's repository
   * (`records/…/essay.md`), or the new page of an old `/museum/network/…`
   * address: the link-rewrite table for rendered texts.
   */
  hrefForPath(path: string): string | null;
  /**
   * The IPFS copy of a source file a text cites, by its repository path or
   * its GitHub address in the Museum's repository, through the release's
   * verified file index; null when the index does not list it.
   */
  hrefForSourceFile(target: string): string | null;
}
