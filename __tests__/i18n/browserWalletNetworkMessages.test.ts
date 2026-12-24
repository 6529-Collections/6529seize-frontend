import { t } from "@/i18n/messages";

it("explains which session key to approve and when to decline", () => {
  const notice = t("en-US", "browserConnector.network.grantKeyApproveGuidance");

  expect(notice).toContain(
    "Approve this key only if 6529 Desktop created it for you on this computer"
  );
  expect(notice).toContain(
    "If someone sent you the key or you’re unsure, decline the request"
  );
});
