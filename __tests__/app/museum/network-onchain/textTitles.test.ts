/**
 * @jest-environment node
 */
// The titles the texts index shows: distinct within each list, telling
// namesakes apart by one plain qualifier, and naming a bare title's subject.
import {
  listTitles,
  textTitle,
} from "@/app/museum/network-onchain/_components/textTitles";
import type { OnchainMuseumSnapshot } from "@/lib/museum/onchain/museum";
import {
  buildOnchainMuseumView,
  type OnchainLabeler,
  type OnchainMuseumView,
} from "@/lib/museum/onchain/presentation";
import { textLines } from "@/lib/museum/onchain/texts";
import {
  byLocalId,
  extendedSnapshot,
} from "../../../lib/museum/onchain/extendedFixture";

const KINDS: Readonly<Record<string, string>> = {
  essay: "Essay",
  report: "Report",
  finding_aid: "Folder guide",
};

const labeler: OnchainLabeler = {
  entityGroup: (key) => `group:${key}`,
  entitySingular: (key) => `entity:${key}`,
  family: (recordType) => `family:${recordType}`,
  recordKind: (family, kind) => `${family}/${kind}`,
  recordKindPlural: (family, kind) => `${family}/${kind}s`,
  documentKind: (kind) => KINDS[kind] ?? kind,
  relation: (kind, source, target) => `${source} [${kind}] ${target}`,
  dated: (kind, isoDate) => `${kind} ${isoDate.slice(0, 10)}`,
  textGroup: (kind) => `texts:${kind}`,
  unverifiedGroup: () => "unverified",
};

let snapshot: OnchainMuseumSnapshot;
let view: OnchainMuseumView;
const find = (localId: string) => byLocalId(snapshot, localId);

beforeAll(async () => {
  snapshot = await extendedSnapshot();
  view = buildOnchainMuseumView(snapshot, {
    labeler,
    compare: (left, right) => left.localeCompare(right, "en-US"),
  });
});

function titlesOf(localIds: readonly string[]): string[] {
  const lines = textLines(
    view,
    localIds.map((id) => find(id))
  );
  const titles = listTitles(view, lines);
  return lines.map((line) => titles.get(line.record.subjectId) ?? "");
}

describe("listTitles", () => {
  it("tells namesakes apart by where they are filed", () => {
    // Three essays titled "Conflict at Its Edges": one in Essays, which only
    // repeats the kind, one in Entities and one in Chronologies.
    expect(titlesOf(["DOC-ESSAY-1", "DOC-ESSAY-2", "DOC-ESSAY-3"])).toEqual([
      "Conflict at Its Edges",
      "Conflict at Its Edges (record description)",
      "Conflict at Its Edges (chronologies)",
    ]);
  });

  it("numbers namesakes one qualifier cannot separate, without stacking qualifiers", () => {
    // Same title, same folder, same kind: only a number tells them apart.
    const titles = titlesOf(["DOC-REVIEW-1", "DOC-REVIEW-2"]);
    expect(titles).toEqual([
      "Technical and condition review (1)",
      "Technical and Condition Review (2)",
    ]);
  });

  it("never numbers a namesake into a title the list already shows", () => {
    const lines = textLines(
      view,
      ["DOC-REVIEW-1", "DOC-REVIEW-2", "DOC-WP"].map((id) => find(id))
    );
    const wp = find("DOC-WP");
    const relabelled: OnchainMuseumView = {
      ...view,
      labelOf: (record) =>
        record.subjectId === wp.subjectId
          ? "Technical and condition review (1)"
          : view.labelOf(record),
    };
    const titles = listTitles(relabelled, lines);
    expect(lines.map((line) => titles.get(line.record.subjectId))).toEqual([
      "Technical and condition review (2)",
      "Technical and Condition Review (3)",
      "Technical and condition review (1)",
    ]);
  });

  it("leaves a title no other text in the list shares", () => {
    expect(titlesOf(["DOC-ESSAY-1", "DOC-WP"])).toEqual([
      "Conflict at Its Edges",
      "WP-3 source register",
    ]);
  });
});

describe("textTitle", () => {
  it("names the subject of a bare title, unless the title already names it", () => {
    const text = find("DOC-LINKED");
    const subject = view.aboutOf(text)[0]!;
    const relabel = (title: string): OnchainMuseumView => ({
      ...view,
      labelOf: (record) =>
        record.subjectId === text.subjectId ? title : view.labelOf(record),
    });
    expect(textTitle(relabel("Alt text"), text)).toBe(
      `Alt text: ${view.labelOf(subject)}`
    );
    expect(textTitle(relabel(view.labelOf(subject)), text)).toBe(
      view.labelOf(subject)
    );
    // A title of three words or more stays as written.
    expect(textTitle(relabel("Technical and condition review"), text)).toBe(
      "Technical and condition review"
    );
  });
});
