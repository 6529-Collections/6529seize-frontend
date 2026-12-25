import {
  editPrompt,
  editedVoterNote,
  entryEditWords,
} from "@/components/chain-waves/chainEntryEditWords";
import * as localeDictionaries from "@/i18n/localeDictionaries";
import { resetVoteCredit } from "@/lib/chain-waves/entryEdit";

const EDIT_WORDS = entryEditWords("en-US");
const E = `0x${"e0".repeat(32)}`;
const E1 = `0x${"e1".repeat(32)}`;
const E2 = `0x${"e2".repeat(32)}`;
const OTHER = `0x${"0f".repeat(32)}`;

describe("the voter's sentence on an edited entry", () => {
  it("says one vote in the singular", () => {
    expect(editedVoterNote("en-US", 1n)).toBe(
      "This entry was edited, so your 1 vote on it was reset. You can use it again."
    );
  });

  it("says more votes in the plural, with the number", () => {
    expect(editedVoterNote("en-US", 25n)).toBe(
      "This entry was edited, so your 25 votes on it were reset. You can use them again."
    );
    expect(editedVoterNote("en-US", 1200n)).toBe(
      "This entry was edited, so your 1,200 votes on it were reset. You can use them again."
    );
  });

  it("says nothing to a viewer with no votes reset", () => {
    expect(editedVoterNote("en-US", 0n)).toBeNull();
    expect(editedVoterNote("en-US", -5n)).toBeNull();
  });
});

describe("the votes an edit reset, from the viewer's current Vote records", () => {
  it("counts 100, not 200, once a later vote's walk released the vote on e", () => {
    // 100 on e; an edit made e'; 100 on e' needed the room, so its walk
    // released e's vote and its record is gone; a second edit made e''.
    const records = [{ entryId: E1, value: "100" }];
    const reset = resetVoteCredit(records, [E, E1]);
    expect(reset).toBe(100n);
    expect(editedVoterNote("en-US", reset)).toBe(
      "This entry was edited, so your 100 votes on it were reset. You can use them again."
    );
  });

  it("counts 200 when the second vote fit beside the first and both still stand", () => {
    const records = [
      { entryId: E, value: "100" },
      { entryId: E1, value: "100" },
    ];
    const reset = resetVoteCredit(records, [E, E1]);
    expect(reset).toBe(200n);
    expect(editedVoterNote("en-US", reset)).toBe(
      "This entry was edited, so your 200 votes on it were reset. You can use them again."
    );
  });

  it("counts a vote against by its size, and leaves out the latest version and other entries", () => {
    const records = [
      { entryId: E.toUpperCase().replace("0X", "0x"), value: "-30" },
      { entryId: E2, value: "50" },
      { entryId: OTHER, value: "70" },
      { entryId: E1, value: "not a number" },
    ];
    expect(resetVoteCredit(records, [E, E1])).toBe(30n);
    expect(resetVoteCredit([], [E])).toBe(0n);
  });

  it("counts and says a sum above 2^53 exactly", () => {
    const records = [
      { entryId: E, value: "9007199254740993" },
      { entryId: E1, value: "2" },
    ];
    const reset = resetVoteCredit(records, [E, E1]);
    expect(reset).toBe(9_007_199_254_740_995n);
    expect(editedVoterNote("en-US", reset)).toBe(
      "This entry was edited, so your 9,007,199,254,740,995 votes on it were reset. You can use them again."
    );
  });
});

describe("the author's words", () => {
  it("asks with the minutes left and says what an edit does to votes", () => {
    expect(editPrompt("en-US", 9)).toBe(
      "Edit your entry? 9 minutes left. Editing resets every vote on it, and the voters get their votes back."
    );
    expect(editPrompt("en-US", 1)).toContain("1 minute left.");
  });

  it("names the record Edited and keeps media plainly", () => {
    expect(EDIT_WORDS.edited).toBe("Edited");
    expect(EDIT_WORDS.replaceMedia).toBe("Replace");
    expect(EDIT_WORDS.mediaLink("image/png")).toBe("Current image");
    expect(EDIT_WORDS.filesKept(2)).toBe("2 attached files stay");
  });

  it("says why Edit waits after an edit without promising when it shows", () => {
    expect(EDIT_WORDS.behind).toBe(
      "Your last edit isn't on this page yet, so you can't edit again until it shows here. Reload the page to check."
    );
    expect(EDIT_WORDS.behind).not.toMatch(/minute|second|soon/i);
  });

  it("uses no spec or profile words", () => {
    const all = JSON.stringify(EDIT_WORDS) + editPrompt("en-US", 5);
    expect(all).not.toMatch(/profile|manifest|0x/i);
    expect(all).not.toMatch(/SUBMISSION_|EDITED|ACTIVE/);
  });
});

describe("localized edits", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("selects the original count's plural even above the safe integer limit", () => {
    jest.spyOn(localeDictionaries, "getLocaleDictionary").mockReturnValue({
      "chainIdentity.waves.entryEdit.votesReset.one": "Сброшен {count} голос",
      "chainIdentity.waves.entryEdit.votesReset.few": "Сброшены {count} голоса",
      "chainIdentity.waves.entryEdit.votesReset.many":
        "Сброшено {count} голосов",
    });
    const count = new Intl.NumberFormat("ru-RU");
    const one = 9_007_199_254_741_021n;
    const few = one + 1n;
    const many = one + 4n;
    expect(editedVoterNote("ru-RU", one)).toBe(
      `Сброшен ${count.format(one)} голос`
    );
    expect(editedVoterNote("ru-RU", few)).toBe(
      `Сброшены ${count.format(few)} голоса`
    );
    expect(editedVoterNote("ru-RU", many)).toBe(
      `Сброшено ${count.format(many)} голосов`
    );
    expect(editedVoterNote("ru-RU", 0n)).toBeNull();
  });

  it("keeps English grammar while a dictionary is still loading", () => {
    jest
      .spyOn(localeDictionaries, "getLocaleDictionary")
      .mockReturnValue(undefined);
    expect(editedVoterNote("ru-RU", 21n)).toBe(editedVoterNote("en-US", 21n));
    expect(editedVoterNote("ja-JP", 1n)).toBe(editedVoterNote("en-US", 1n));
    expect(entryEditWords("fr-FR").filesKept(1)).toBe("1 attached file stays");
    expect(EDIT_WORDS.filesKept(1200)).toBe("1200 attached files stay");
  });

  it("selects complete labels for remaining time, attachments and each media type", () => {
    jest.spyOn(localeDictionaries, "getLocaleDictionary").mockReturnValue({
      "chainIdentity.waves.entryEdit.prompt.few": "Осталось {count} минуты",
      "chainIdentity.waves.entryEdit.filesKept.many":
        "Останется {count} файлов",
      "chainIdentity.waves.entryEdit.mediaLink.image": "Текущее изображение",
      "chainIdentity.waves.entryEdit.mediaLink.video": "Текущее видео",
      "chainIdentity.waves.entryEdit.mediaLink.audio": "Текущая аудиозапись",
      "chainIdentity.waves.entryEdit.mediaLink.file": "Текущий файл",
    });
    const words = entryEditWords("ru-RU");
    expect(editPrompt("ru-RU", 2)).toBe("Осталось 2 минуты");
    expect(words.filesKept(12)).toBe("Останется 12 файлов");
    expect(words.mediaLink("image/png")).toBe("Текущее изображение");
    expect(words.mediaLink("video/mp4")).toBe("Текущее видео");
    expect(words.mediaLink("audio/wav")).toBe("Текущая аудиозапись");
    expect(words.mediaLink("application/pdf")).toBe("Текущий файл");
  });
});
