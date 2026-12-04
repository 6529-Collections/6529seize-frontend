import { ReviewDistributionPlanTableSubscriptionFooterModal } from "@/components/distribution-plan-tool/review-distribution-plan/table/ReviewDistributionPlanTableSubscriptionFooterModal";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

describe("ReviewDistributionPlanTableSubscriptionFooterModal", () => {
  it("locks and restores background content while open", () => {
    const { container, unmount } = render(
      <ReviewDistributionPlanTableSubscriptionFooterModal
        title="Distribution modal"
        onClose={jest.fn()}
      >
        Modal body
      </ReviewDistributionPlanTableSubscriptionFooterModal>
    );

    expect(container).toHaveAttribute("aria-hidden", "true");
    expect(container.inert).toBe(true);

    unmount();

    expect(container).not.toHaveAttribute("aria-hidden");
    expect(container.inert).toBeFalsy();
  });

  it("blocks Escape and hides the close control for required or busy dialogs", async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const { rerender } = render(
      <ReviewDistributionPlanTableSubscriptionFooterModal
        title="Distribution modal"
        onClose={onClose}
        isDismissable={false}
      >
        Modal body
      </ReviewDistributionPlanTableSubscriptionFooterModal>
    );

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Close modal" })).toBeNull();

    rerender(
      <ReviewDistributionPlanTableSubscriptionFooterModal
        title="Distribution modal"
        onClose={onClose}
      >
        Modal body
      </ReviewDistributionPlanTableSubscriptionFooterModal>
    );

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("runs leave cleanup and restores focus to the opener", async () => {
    const user = userEvent.setup();
    const onAfterLeave = jest.fn();

    function ReviewDialogFixture() {
      const [show, setShow] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setShow(true)}>
            Open review dialog
          </button>
          <ReviewDistributionPlanTableSubscriptionFooterModal
            show={show}
            title="Distribution modal"
            onClose={() => setShow(false)}
            onAfterLeave={onAfterLeave}
          >
            Modal body
          </ReviewDistributionPlanTableSubscriptionFooterModal>
        </>
      );
    }

    render(<ReviewDialogFixture />);
    const opener = screen.getByRole("button", { name: "Open review dialog" });
    await user.click(opener);
    expect(
      screen.getByRole("dialog", { name: "Distribution modal" })
    ).toBeVisible();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(onAfterLeave).toHaveBeenCalledTimes(1);
      expect(opener).toHaveFocus();
    });
  });
});
