import { fireEvent, render, screen } from "@testing-library/react";
import { DistributionPlanToolStep } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import StepHeader from "@/components/distribution-plan-tool/common/StepHeader";
import CreateSnapshotTableRow from "@/components/distribution-plan-tool/create-snapshots/table/CreateSnapshotTableRow";
import DistributionPlanToolSidebar from "@/components/distribution-plan-tool/distribution-plan-tool-sidebar/DistributionPlanToolSidebar";
import { t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

const mockCopy = jest.fn();
jest.mock("react-use", () => ({
  useCopyToClipboard: () => [null, mockCopy],
}));

it("uses the selected locale for progress while preserving CSV headers", () => {
  render(
    <>
      <DistributionPlanToolSidebar />
      <StepHeader step={DistributionPlanToolStep.CREATE_CUSTOM_SNAPSHOT} />
    </>
  );

  const progress = t("fr-FR", "distributionPlanActions.stepOf", {
    step: "1",
    count: "7",
  });
  expect(progress).not.toBe("Step 1 of 7");
  expect(
    screen.getByText(progress, { normalizer: (text) => text.trim() })
  ).toBeVisible();
  expect(
    screen.getByRole("heading", {
      name: t("fr-FR", "distributionPlanActions.customSnapshotsTitle"),
    })
  ).toBeVisible();
  const instructions = t(
    "fr-FR",
    "distributionPlanActions.customSnapshotsInstructions",
    {
      header: "Owner",
    }
  );
  expect(
    screen.getByText(instructions, { normalizer: (text) => text.trim() })
  ).toHaveTextContent("Owner");
});

it("localizes snapshot actions while preserving names and raw block numbers", () => {
  const name = "Early Supporters #9";
  render(
    <table>
      <tbody>
        <CreateSnapshotTableRow
          snapshot={{
            id: "snapshot",
            name,
            description: "",
            tokenIds: null,
            walletsCount: null,
            tokensCount: null,
            contract: null,
            blockNo: 12345678,
            consolidateBlockNo: null,
            download: null,
            allowlistId: "plan",
            order: 0,
          }}
          refreshDownloads={jest.fn()}
        />
      </tbody>
    </table>
  );

  expect(
    screen.getByText(t("fr-FR", "distributionPlanActions.starting"))
  ).toBeVisible();
  expect(
    screen.getByRole("button", {
      name: t("fr-FR", "distributionPlanActions.showTokenIds", { name }),
    })
  ).toBeEnabled();
  const label = t("fr-FR", "emma.blockNumberLabel");
  const button = screen.getByRole("button", {
    name: t("fr-FR", "distributionPlanActions.copyField", { label }),
  });
  fireEvent.click(button);
  expect(mockCopy).toHaveBeenCalledWith("12345678");
  expect(button).toHaveAccessibleName(
    t("fr-FR", "distributionPlanActions.fieldCopied", { label })
  );
});
