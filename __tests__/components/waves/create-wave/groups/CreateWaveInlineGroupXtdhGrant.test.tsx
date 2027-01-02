import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateWaveInlineGroupXtdhGrant from "@/components/waves/create-wave/groups/CreateWaveInlineGroupXtdhGrant";

describe("saved xTDH grants", () => {
  it("hides the grant and requires explicit removal", async () => {
    const user = userEvent.setup();
    const onRemove = jest.fn();
    render(
      <CreateWaveInlineGroupXtdhGrant
        beneficiaryGrantId="old-grant"
        onRemove={onRemove}
      />
    );
    expect(screen.queryByText("old-grant")).toBeNull();
    expect(
      screen.getByText(/This rule no longer grants access/)
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Remove · Inactive rule" })
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("cannot replace a grant after removal", () => {
    render(
      <CreateWaveInlineGroupXtdhGrant
        beneficiaryGrantId={null}
        onRemove={jest.fn()}
      />
    );
    expect(screen.getByRole("status")).toHaveTextContent("Rule removed");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
