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

it("allows a single replacement and only blocks saving an empty draft", async () => {
  const { onSave, user } = renderGallery();
  const file = new File(["replacement"], "replacement.png", {
    type: "image/png",
  });
  const minimum = "Keep at least one photo.";
  const save = screen.getByRole("button", { name: "Save changes" });

  expect(screen.queryByText(minimum)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Replace all" }));
  await user.upload(screen.getByLabelText("Select photos"), file);

  expect(
    screen.getByRole("button", { name: "Preview replacement.png" })
  ).toHaveAccessibleDescription("New");
  expect(screen.queryByText(minimum)).not.toBeInTheDocument();
  expect(save).toBeEnabled();

  await user.click(
    screen.getByRole("button", { name: "Remove replacement.png" })
  );
  expect(screen.getByText(minimum)).toBeVisible();
  expect(screen.getByRole("button", { name: "Add photos" })).toHaveFocus();
  expect(save).toBeDisabled();
  await user.click(save);
  expect(onSave).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Add photos" }));
  await user.upload(screen.getByLabelText("Select photos"), file);
  expect(screen.queryByText(minimum)).not.toBeInTheDocument();
  expect(save).toBeEnabled();
});
