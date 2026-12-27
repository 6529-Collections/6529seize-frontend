import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";

const reviewMessages = [
  "browserConnector.wallet.requesterNotice",
  "browserConnector.network.grantRatingBudgets",
  "browserConnector.network.grantRatingBudgetsInactive",
  "browserConnector.network.grantKeyApproveGuidance",
  "browserConnector.tx.transfer.codeChecking",
  "browserConnector.tx.transfer.codeCheckFailed",
  "browserConnector.tx.sender.checkUnavailable",
  "browserConnector.tx.sender.confirmUnavailable",
  "browserConnector.tx.check.withoutSimulation",
  "browserConnector.tx.price.confirmUnavailable",
  "browserConnector.tx.check.cannotSimulate",
] as const;

it.each(MESSAGE_LOCALES)(
  "includes the Desktop review controls and separate limits in %s",
  (locale) => {
    for (const key of reviewMessages) {
      if (locale !== "en-GB") {
        expect(getMessageLocale(locale, key)).toBe(locale);
      }
      const message = t(locale, key, { rep: "4321", nic: "5678" });
      expect(message.trim()).not.toBe("");
      if (key.startsWith("browserConnector.network.grantRatingBudgets")) {
        const space = locale === "lt-LT" ? "\u00a0" : " ";
        expect(message).toContain(`4321${space}REP`);
        expect(message).toContain(`5678${space}NIC`);
      }
    }
  }
);

it("explains which session key to approve and when to decline", () => {
  const notice = t("en-US", "browserConnector.network.grantKeyApproveGuidance");

  expect(notice).toContain(
    "Approve this key only if 6529 Desktop created it for you on this computer"
  );
  expect(notice).toContain(
    "If someone sent you the key or you’re unsure, decline the request"
  );
});
