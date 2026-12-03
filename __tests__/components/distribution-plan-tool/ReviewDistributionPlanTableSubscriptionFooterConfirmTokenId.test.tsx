import { ConfirmTokenIdModal } from "@/components/distribution-plan-tool/review-distribution-plan/table/ReviewDistributionPlanTableSubscriptionFooterConfirmTokenId";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("ConfirmTokenIdModal", () => {
  const mockOnConfirm = jest.fn();
  const mockPlan = { id: "1", name: "Meme 123 drop" } as any;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("prefills token id from plan name", () => {
    render(
      <ConfirmTokenIdModal
        plan={mockPlan}
        show={true}
        onConfirm={mockOnConfirm}
      />
    );
    const input = screen.getByRole("spinbutton") as HTMLInputElement;
    expect(input.value).toBe("123");
  });

  it("keeps the input focused when Escape cannot dismiss confirmation", async () => {
    const user = userEvent.setup();
    render(<ConfirmTokenIdModal plan={mockPlan} onConfirm={mockOnConfirm} />);

    const input = screen.getByRole("spinbutton");
    await user.click(input);
    await user.keyboard("{Escape}");

    expect(input).toHaveFocus();
    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  it("uses the current saved token when reopened after discarding a draft", async () => {
    const user = userEvent.setup();
    const onAfterLeave = jest.fn();
    const onClose = jest.fn();
    const props = {
      plan: mockPlan,
      onConfirm: mockOnConfirm,
      onClose,
      onAfterLeave,
    };
    const { rerender } = render(
      <ConfirmTokenIdModal {...props} initialTokenId="123" />
    );

    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "456");
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(
      <ConfirmTokenIdModal {...props} initialTokenId="123" show={false} />
    );
    await waitFor(() => expect(onAfterLeave).toHaveBeenCalledTimes(1));

    rerender(<ConfirmTokenIdModal {...props} initialTokenId="789" />);
    expect(screen.getByRole("spinbutton")).toHaveValue(789);
  });

  it("calls onConfirm when confirm button is clicked with valid token id", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmTokenIdModal
        plan={mockPlan}
        show={true}
        onConfirm={mockOnConfirm}
      />
    );
    const confirmButton = screen.getByText("Confirm");
    await user.click(confirmButton);
    expect(mockOnConfirm).toHaveBeenCalledWith("123");
  });

  it("calls onConfirm when Enter key is pressed with valid token id", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmTokenIdModal
        plan={mockPlan}
        show={true}
        onConfirm={mockOnConfirm}
      />
    );
    const input = screen.getByRole("spinbutton");
    input.focus();
    await user.keyboard("{Enter}");
    expect(mockOnConfirm).toHaveBeenCalledWith("123");
  });

  it("does not call onConfirm when Enter key is pressed with invalid token id", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmTokenIdModal
        plan={mockPlan}
        show={true}
        onConfirm={mockOnConfirm}
      />
    );
    const input = screen.getByRole("spinbutton") as HTMLInputElement;
    await user.clear(input);
    await user.type(input, "abc");
    input.focus();
    await user.keyboard("{Enter}");
    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  it("disables confirm button when token id is invalid", () => {
    render(
      <ConfirmTokenIdModal
        plan={{ id: "1", name: "Meme drop" } as any}
        show={true}
        onConfirm={mockOnConfirm}
      />
    );
    const confirmButton = screen.getByText("Confirm");
    expect(confirmButton).toBeDisabled();
  });

  it("enables confirm button when token id is valid", () => {
    render(
      <ConfirmTokenIdModal
        plan={mockPlan}
        show={true}
        onConfirm={mockOnConfirm}
      />
    );
    const confirmButton = screen.getByText("Confirm");
    expect(confirmButton).not.toBeDisabled();
  });
});
