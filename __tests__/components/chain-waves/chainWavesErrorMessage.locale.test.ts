import {
  chainWavesErrorMessage,
  chainWriteFailure,
  editRefusalWords,
  withdrawalPendingMessage,
} from "@/components/chain-waves/chainWavesErrorMessage";
import * as dictionaries from "@/i18n/localeDictionaries";
import { t, type MessageKey } from "@/i18n/messages";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";

const charge = "Gebühr abgebucht. {reason}";
const refused = (code: string) =>
  new ChainOperationError("failed", "Refused", code);

afterEach(() => {
  jest.restoreAllMocks();
});

it.each([
  ["vote", "NOT_ELIGIBLE", "chainIdentity.waves.refusal.vote.NOT_ELIGIBLE"],
  [
    "ballot",
    "NOT_ELIGIBLE",
    "chainIdentity.waves.refusal.shared.POLL_NOT_ELIGIBLE",
  ],
  ["rating", "NOT_ELIGIBLE", "chainIdentity.waves.refusal.rating.NOT_ELIGIBLE"],
  ["entry", "NOT_ELIGIBLE", "chainIdentity.waves.entry.refused.notEligible"],
  ["decision", "NOT_FOUND", "chainIdentity.waves.refusal.decision.NOT_FOUND"],
  [
    "decisionAdmin",
    "NOT_FOUND",
    "chainIdentity.waves.refusal.decisionAdmin.NOT_FOUND",
  ],
  [
    "waveCreate",
    "GROUP_NOT_FOUND",
    "chainIdentity.waves.refusal.waveCreate.GROUP_NOT_FOUND",
  ],
  [
    "withdrawal",
    "ENTRY_NOT_ACTIVE",
    "chainIdentity.waves.refusal.withdrawal.ENTRY_NOT_ACTIVE",
  ],
  [
    "disqualify",
    "ENTRY_NOT_ACTIVE",
    "chainIdentity.waves.refusal.disqualify.ENTRY_NOT_ACTIVE",
  ],
  ["group", "GROUP_NOT_FOUND", "chainIdentity.waves.refusal.group.NOT_FOUND"],
  ["poll", "NOT_FOUND", "waves.chainSettings.refusal.chainNotFound"],
  ["edit", "STALE_VERSION", "chainIdentity.waves.refusal.edit.STALE_VERSION"],
  ["settings", "NOT_FOUND", "chainIdentity.waves.refusal.shared.NOT_FOUND"],
  [
    "settle",
    "ENTRY_NOT_IN_DECISION",
    "chainIdentity.waves.refusal.shared.ENTRY_NOT_IN_DECISION",
  ],
] as const)(
  "translates %s's specific %s before the fee wrapper",
  (write, code, key) => {
    jest.spyOn(dictionaries, "getLocaleDictionary").mockReturnValue({
      "chainIdentity.action.failedCharged": charge,
      [key satisfies MessageKey]: "Abgelehnt.",
    });
    expect(chainWriteFailure("de-DE", refused(code), "", write)).toBe(
      "Gebühr abgebucht. Abgelehnt."
    );
  }
);

it("keeps the prior vote separate from stale settings and never confirms an unsettled fee", () => {
  jest.spyOn(dictionaries, "getLocaleDictionary").mockReturnValue({
    "chainIdentity.action.failedCharged": charge,
    "chainIdentity.waves.refusal.vote.STALE_VOTE":
      "Deine Stimme wurde geändert.",
    "chainIdentity.waves.entry.refused.stale":
      "Die Einstellungen wurden geändert.",
  });
  const error = new ChainOperationError(
    "failed",
    "Refused",
    "STALE_VERSION",
    {},
    {
      status: {
        status: "failed",
        final: false,
        height: 100,
        result: { code: 0x0204, name: "STALE_VERSION", detail: 5 * 0x10000 },
      },
    }
  );
  expect(chainWavesErrorMessage("de-DE", error)).toBe(
    "Deine Stimme wurde geändert."
  );
  expect(chainWavesErrorMessage("de-DE", error, "ballot")).toBe(
    "Die Einstellungen wurden geändert."
  );
  const gateway = new ChainGatewayError(
    422,
    "inadmissible",
    "0x0204 STALE_VERSION, detail 327680"
  );
  expect(chainWavesErrorMessage("de-DE", gateway)).toBe(
    "Deine Stimme wurde geändert."
  );
});

it("includes the balance hint and caller's own reason inside the localized charge only when appropriate", () => {
  jest.spyOn(dictionaries, "getLocaleDictionary").mockReturnValue({
    "chainIdentity.action.failedCharged": charge,
    "chainIdentity.fee.shortWithHint":
      "{reason} Öffne {walletsTab} und wähle {getAction}.",
    "chainIdentity.wallets.heading": "Wallets",
    "chainIdentity.fees.drip": "$fake6529 holen",
    "chainIdentity.error.FEE_UNCOVERED": "Zu wenig Guthaben.",
    "chainIdentity.waves.poll.refused.limit":
      "Höchstens {max} offene Umfragen.",
  });
  expect(chainWavesErrorMessage("de-DE", refused("FEE_UNCOVERED"))).toBe(
    "Gebühr abgebucht. Zu wenig Guthaben. Öffne Wallets und wähle $fake6529 holen."
  );
  expect(chainWavesErrorMessage("de-DE", refused("POLL_LIMIT"), "poll")).toBe(
    "Gebühr abgebucht. Höchstens 16 offene Umfragen."
  );
  expect(
    chainWavesErrorMessage(
      "de-DE",
      refused("POLL_LIMIT"),
      "poll",
      () => "Eigener Grund."
    )
  ).toBe("Gebühr abgebucht. Eigener Grund.");
  expect(
    chainWavesErrorMessage(
      "de-DE",
      Object.assign(new Error("User rejected"), { code: 4001 })
    )
  ).toBeNull();
});

it("distinguishes an unsigned draft from an edit refused in a block, retaining the original error", () => {
  jest.spyOn(dictionaries, "getLocaleDictionary").mockReturnValue({
    "chainIdentity.action.failedCharged": charge,
    "chainIdentity.waves.refusal.edit.STALE_DRAFT": "Nichts wurde signiert.",
    "chainIdentity.waves.refusal.edit.STALE_VERSION": "Änderung abgelehnt.",
    "chainIdentity.waves.refusal.edit.IMPORTED": "Importierter Eintrag.",
    "chainIdentity.waves.entryEdit.closed": "Frist abgelaufen.",
    "chainIdentity.error.draftMismatch": "Ungültiger Entwurf.",
  });
  const stale =
    "This entry changed since you opened it. Nothing was signed. Reload the page to edit its latest version.";
  const error = new ChainOperationError("rejected", stale, "STALE_VERSION");
  expect(chainWavesErrorMessage("de-DE", error, "edit")).toBe(
    "Nichts wurde signiert."
  );
  expect(error).toMatchObject({
    message: stale,
    reason: "rejected",
    resultName: "STALE_VERSION",
  });
  expect(
    chainWavesErrorMessage("de-DE", refused("STALE_VERSION"), "edit")
  ).toBe("Gebühr abgebucht. Änderung abgelehnt.");
  const imported = new ChainOperationError(
    "rejected",
    "This entry was brought over from 6529.io, so it can't be edited.",
    "EDIT_WINDOW_CLOSED"
  );
  expect(chainWavesErrorMessage("de-DE", imported, "edit")).toBe(
    "Importierter Eintrag."
  );
  expect(editRefusalWords("EDIT_WINDOW_CLOSED")).toBe(
    "The 15 minutes to edit this entry are over, so it can't be edited any more."
  );
  expect(editRefusalWords("UNKNOWN_NAME")).toBeUndefined();
  expect(
    chainWavesErrorMessage(
      "de-DE",
      new ChainOperationError("draft_mismatch", stale),
      "edit"
    )
  ).toBe("Ungültiger Entwurf.");
});

it("translates only exact site-authored sentences and keeps entry limit formatting", () => {
  jest.spyOn(dictionaries, "getLocaleDictionary").mockReturnValue({
    "chainIdentity.waves.refusal.entry.changed": "Gerade bearbeitet.",
    "chainIdentity.waves.refusal.entry.versions": "Versionen nicht lesbar.",
    "chainIdentity.waves.entry.refused.entryCount":
      "Grenze von {limit} Einträgen erreicht.",
    "chainIdentity.waves.withdraw.pending": "Noch in keinem Block.",
  });
  const show = (sentence: string) =>
    chainWriteFailure(
      "de-DE",
      new ChainOperationError("rejected", sentence),
      "",
      "entry"
    );
  const edited = "This entry was just edited. Try again in a moment.";
  expect(show(edited)).toBe("Gerade bearbeitet.");
  expect(show(edited + " More.")).toBe(edited + " More.");
  expect(
    show("This entry's versions couldn't be read from the 6529 Network.")
  ).toBe("Versionen nicht lesbar.");
  expect(
    show("You already have 1200 entries in this decision, the most it allows.")
  ).toBe("Grenze von 1.200 Einträgen erreicht.");
  const message = t("en-US", "chainIdentity.waves.withdraw.pending");
  expect(withdrawalPendingMessage("de-DE", message)).toBe(
    "Noch in keinem Block."
  );
  expect(withdrawalPendingMessage("de-DE", message + " More.")).toBe(
    message + " More."
  );
});
