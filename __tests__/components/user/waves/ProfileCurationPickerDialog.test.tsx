import type { ComponentProps, ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ProfileCurationPickerDialog from "@/components/user/waves/ProfileCurationPickerDialog";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";

jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({
    children,
    isOpen,
    title,
  }: {
    readonly children: ReactNode;
    readonly isOpen: boolean;
    readonly title: string;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));

function curation(id: string): ApiWaveCuration {
  return {
    id,
    name: id,
    wave_id: "wave",
    group_id: "group",
    created_at: 1,
    updated_at: 1,
    priority_order: 0,
  };
}

function pickerProps(): ComponentProps<typeof ProfileCurationPickerDialog> {
  return {
    title: "Choose a Curation",
    isOpen: true,
    onClose: jest.fn(),
    curations: [curation("Photography"), curation("Comics")],
    selectedCurationId: "Photography",
    submittingCurationId: null,
    isLoading: false,
    isError: false,
    isFetching: false,
    onRetry: jest.fn(),
    onSelectCuration: jest.fn(),
    onCreateCuration: jest.fn(),
  };
}

it("selects a different curation once and locks selection while it is being saved", () => {
  const props = pickerProps();
  const { rerender } = render(<ProfileCurationPickerDialog {...props} />);
  expect(screen.getByRole("dialog", { name: props.title })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Photography" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Comics" }));
  expect(props.onSelectCuration).toHaveBeenCalledWith("Comics");
  rerender(
    <ProfileCurationPickerDialog {...props} submittingCurationId="Comics" />
  );
  const submitting = screen.getByRole("button", { name: /Comics/ });
  expect(submitting).toBeDisabled();
  fireEvent.click(submitting);
  expect(props.onSelectCuration).toHaveBeenCalledTimes(1);
});
it("keeps loading, retry and empty-state creation actions in the picker", () => {
  const props = pickerProps();
  const { rerender } = render(
    <ProfileCurationPickerDialog {...props} isLoading />
  );
  expect(screen.getByText("Loading Curations…")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Comics" })
  ).not.toBeInTheDocument();
  rerender(<ProfileCurationPickerDialog {...props} isError />);
  expect(screen.getByText("Unable to load Curations.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(props.onRetry).toHaveBeenCalledTimes(1);
  rerender(<ProfileCurationPickerDialog {...props} curations={[]} />);
  expect(
    screen.getByText("This Wave has no Curations yet.")
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Create another Curation" })
  );
  expect(props.onCreateCuration).toHaveBeenCalledTimes(1);
});
