import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiGroupBeneficiaryGrantMatchMode } from "@/generated/models/ApiGroupBeneficiaryGrantMatchMode";
import CreateWaveInlineGroupXtdhGrant from "@/components/waves/create-wave/groups/CreateWaveInlineGroupXtdhGrant";

describe("saved xTDH grants", () => {
  it.each([
    [
      ApiGroupBeneficiaryGrantMatchMode.AnyToken,
      "Members must hold at least one token in this xTDH grant.",
    ],
    [
      ApiGroupBeneficiaryGrantMatchMode.AllTokens,
      "Members must hold every token in this xTDH grant.",
    ],
  ] as const)(
    "keeps %s visible and only offers removal",
    async (mode, label) => {
      const user = userEvent.setup();
      const onRemove = jest.fn();
      render(
        <CreateWaveInlineGroupXtdhGrant
          beneficiaryGrantId="old-grant"
          beneficiaryGrantMatchMode={mode}
          onRemove={onRemove}
        />
      );
      expect(screen.getByText("old-grant")).toBeInTheDocument();
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getAllByRole("button")).toHaveLength(1);
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(onRemove).not.toHaveBeenCalled();
      await user.click(
        screen.getByRole("button", { name: "Remove grant rule" })
      );
      expect(onRemove).toHaveBeenCalledTimes(1);
    }
  );

  it("cannot replace a grant after removal", () => {
    render(
      <CreateWaveInlineGroupXtdhGrant
        beneficiaryGrantId={null}
        beneficiaryGrantMatchMode={ApiGroupBeneficiaryGrantMatchMode.AnyToken}
        onRemove={jest.fn()}
      />
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "You removed the xTDH grant rule from this draft."
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
