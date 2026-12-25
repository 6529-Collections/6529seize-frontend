import { render, screen } from "@testing-library/react";
import { zeroAddress } from "viem";
import DraftCallSummary from "@/app/provenance/governance/_components/DraftCallSummary";
import { t } from "@/i18n/messages";
import { describeAction, type Action } from "@/lib/provenance-core/actions";
import { registryPins } from "@/lib/provenance-core/config/registries";
import {
  buildGovernanceSafeTxs,
  decodeGovernanceSafeTx,
  safeTxTypedDataJson,
} from "@/lib/provenance-core/governance";

const subjectId = `0x${"ab".repeat(32)}` as const;
const reasonDigest = `0x${"cd".repeat(32)}` as const;
const address = "0x1111111111111111111111111111111111111111";
const literal = "SCHEMA_v1.0";
const cid = `0x01551220${"cd".repeat(32)}` as const;
const documentHash = {
  algorithm: 1,
  digest: reasonDigest,
  canonicalizationId: subjectId,
};
const schema = {
  kind: "registerSchema",
  literal,
  documentHash,
  cid,
  document: "0x",
} as const;
const range = {
  kind: "deleteVersions",
  subjectId,
  reasonDigest,
  fromVersion: 12345,
  toVersion: 12348,
} as const;

const calls: [Action, string][] = [
  [
    { kind: "registerCanonicalization", literal, specCid: cid },
    t("de-DE", "provenance.governance.calls.registerCanonicalization", {
      literal,
    }),
  ],
  [
    { kind: "registerRecordType", literal },
    t("de-DE", "provenance.governance.calls.registerRecordType", { literal }),
  ],
  [
    schema,
    t("de-DE", "provenance.governance.calls.registerSchema", { literal }),
  ],
  [
    { kind: "deleteVersion", subjectId, version: 12345, reasonDigest },
    t("de-DE", "provenance.governance.calls.deleteVersion", {
      subjectId,
      version: 12345,
    }),
  ],
  [
    range,
    t("de-DE", "provenance.governance.calls.deleteVersions", {
      subjectId,
      fromVersion: 12345,
      toVersion: 12348,
    }),
  ],
  [
    { kind: "deleteSubject", subjectId, reasonDigest },
    t("de-DE", "provenance.governance.calls.deleteSubject", { subjectId }),
  ],
  [
    { kind: "setPublisher", publisher: address, authorized: true },
    t("de-DE", "provenance.governance.calls.authorizePublisher", {
      publisher: address,
    }),
  ],
  [
    { kind: "setPublisher", publisher: address, authorized: false },
    t("de-DE", "provenance.governance.calls.revokePublisher", {
      publisher: address,
    }),
  ],
  [
    { kind: "transferOwnership", newOwner: address },
    t("de-DE", "provenance.governance.calls.transferOwnership", {
      newOwner: address,
    }),
  ],
  [
    { kind: "transferOwnership", newOwner: zeroAddress },
    t("de-DE", "provenance.governance.calls.cancelOwnership"),
  ],
  [
    { kind: "acceptOwnership" },
    t("de-DE", "provenance.governance.kind.acceptOwnership"),
  ],
  [{ kind: "freeze" }, t("de-DE", "provenance.governance.calls.freeze")],
  [
    { kind: "declareSuccessor", successor: address },
    t("de-DE", "provenance.governance.calls.declareSuccessor", {
      successor: address,
    }),
  ],
];

describe("DraftCallSummary", () => {
  it.each(calls)(
    "keeps the exact plan description beside %j",
    (action, translation) => {
      render(<DraftCallSummary action={action} locale="de-DE" />);
      expect(screen.getByText(describeAction(action))).toHaveAttribute(
        "lang",
        "en-US"
      );
      expect(screen.getByText(translation)).toHaveAttribute("lang", "de-DE");
    }
  );

  it("keeps raw version identifiers, subject ID, encoded plan and typed data unchanged across locale switches", () => {
    const pin = registryPins[0]!;
    const plan = () => buildGovernanceSafeTxs(pin, [range], 19n)[0]!;
    const before = plan();
    const typed = safeTxTypedDataJson(pin.chainId, pin.safe, before.tx);
    const canonical = `Delete versions 12345 to 12348 of subject ${subjectId}`;
    const { container, rerender } = render(
      <DraftCallSummary action={range} locale="en-US" />
    );
    expect(container.textContent).toBe(canonical);
    rerender(<DraftCallSummary action={range} locale="de-DE" />);
    const localized = screen.getByText(/12345/, { selector: '[lang="de-DE"]' });
    expect(localized).toHaveTextContent("12348");
    expect(localized).toHaveTextContent(subjectId);
    expect(screen.getByText(canonical)).toBeVisible();
    const after = plan();
    expect(after).toEqual(before);
    expect(safeTxTypedDataJson(pin.chainId, pin.safe, after.tx)).toBe(typed);
    expect(
      decodeGovernanceSafeTx(pin, after.tx).map((call) => call.description)
    ).toEqual([canonical]);
  });

  it("never substitutes a governance label for embedded documents or publishing", () => {
    const embedded = { ...schema, document: "0x4142" } as const;
    const publishing: Action = { kind: "publish", releaseId: 9, records: [] };
    const { container, rerender } = render(
      <DraftCallSummary action={embedded} locale="de-DE" />
    );
    expect(container.textContent).toBe(describeAction(embedded));
    rerender(<DraftCallSummary action={publishing} locale="de-DE" />);
    expect(container.textContent).toBe(describeAction(publishing));
  });
});
