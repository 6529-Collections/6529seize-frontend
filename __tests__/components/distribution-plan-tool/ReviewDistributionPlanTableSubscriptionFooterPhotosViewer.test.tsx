import { DistributionPhotosViewerModal } from "@/components/distribution-plan-tool/review-distribution-plan/table/ReviewDistributionPlanTableSubscriptionFooterPhotosViewer";
import { MEMES_CONTRACT } from "@/constants/constants";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const savedLink =
  "https://example.test/581-0c3da24c-0b16-4f58-80e3-90de871b16d5.png";
const savedName = "581-0c3da24c-0b16-4f58-80e3-90de871b16d5.png";
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  URL.createObjectURL = jest.fn(() => "blob:pending-photo");
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
});

function renderGallery() {
  const onSave = jest.fn(async () => null);
  const handleClose = jest.fn();
  render(
    <DistributionPhotosViewerModal
      confirmedTokenId="581"
      initialUpload={false}
      photos={[
        { id: 1, contract: MEMES_CONTRACT, card_id: 581, link: savedLink },
      ]}
      isLoading={false}
      error={null}
      isSaving={false}
      onSave={onSave}
      handleClose={handleClose}
    />
  );
  return { onSave, handleClose, user: userEvent.setup() };
}

it("labels only the pending addition and saves it after the existing photo", async () => {
  const { onSave, handleClose, user } = renderGallery();
  const savedPreview = screen.getByRole("button", {
    name: `Preview ${savedName}`,
  });
  const file = new File(["photo"], "new.png", { type: "image/png" });

  await user.click(screen.getByRole("button", { name: "Add photos" }));
  await user.upload(screen.getByLabelText("Select photos"), file);

  expect(savedPreview).not.toHaveAccessibleDescription();
  expect(
    screen.getByRole("button", { name: "Preview new.png" })
  ).toHaveAccessibleDescription("New");
  expect(screen.getAllByText("New")).toHaveLength(1);

  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(onSave).toHaveBeenCalledWith([savedLink, file]);
  expect(handleClose).toHaveBeenCalled();
});

it("allows a single replacement and saves an empty draft after removing it", async () => {
  const { onSave, user } = renderGallery();
  const file = new File(["replacement"], "replacement.png", {
    type: "image/png",
  });
  const save = screen.getByRole("button", { name: "Save changes" });

  await user.click(screen.getByRole("button", { name: "Replace all" }));
  await user.upload(screen.getByLabelText("Select photos"), file);

  expect(
    screen.getByRole("button", { name: "Preview replacement.png" })
  ).toHaveAccessibleDescription("New");
  expect(save).toBeEnabled();

  await user.click(
    screen.getByRole("button", { name: "Remove replacement.png" })
  );
  expect(screen.getByText("0 photos")).toBeVisible();
  expect(screen.getByRole("button", { name: "Add photos" })).toHaveFocus();
  expect(save).toBeEnabled();
  await user.click(save);
  expect(onSave).toHaveBeenCalledWith([]);
});

it("stages clearing the gallery and leaves saved photos alone on cancel", async () => {
  const { onSave, handleClose, user } = renderGallery();
  await user.click(screen.getByRole("button", { name: "Clear all" }));
  expect(screen.getByText("0 photos")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: `Preview ${savedName}` })
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  expect(onSave).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(handleClose).toHaveBeenCalled();
  expect(onSave).not.toHaveBeenCalled();
});

it("shows a pending file's size and the icon-only source link in the preview footer", async () => {
  const { user } = renderGallery();
  const file = new File([new Uint8Array(4_456_448)], "new.png", {
    type: "image/png",
  });

  expect(
    screen.queryByRole("link", { name: /in new tab/ })
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Add photos" }));
  await user.upload(screen.getByLabelText("Select photos"), file);
  await user.click(screen.getByRole("button", { name: "Preview new.png" }));

  const back = screen.getByRole("button", { name: "Back to photos" });
  const open = screen.getByRole("link", {
    name: "Open distribution photo new.png in new tab",
  });
  expect(open).toHaveTextContent(/^$/);
  expect(open).toHaveAttribute("href", "blob:pending-photo");
  expect(open).toHaveAttribute("target", "_blank");
  expect(back.parentElement).toContainElement(open);
  expect(screen.getByText("4.25 MB").nextElementSibling).toBe(
    back.parentElement
  );

  await user.click(back);
  expect(
    screen.queryByRole("link", { name: /in new tab/ })
  ).not.toBeInTheDocument();
  await user.click(
    screen.getByRole("button", { name: `Preview ${savedName}` })
  );
  expect(screen.queryByText("4.25 MB")).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", {
      name: `Open distribution photo ${savedName} in new tab`,
    })
  ).toHaveAttribute("href", savedLink);
});
