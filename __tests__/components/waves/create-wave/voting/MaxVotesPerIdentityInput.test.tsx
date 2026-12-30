import { fireEvent, render, screen } from "@testing-library/react";
import MaxVotesPerIdentityInput from "@/components/waves/create-wave/voting/MaxVotesPerIdentityInput";
import { CREATE_WAVE_VALIDATION_ERROR } from "@/helpers/waves/create-wave.validation";

describe("MaxVotesPerIdentityInput", () => {
  it("shows the configured value", () => {
    render(
      <MaxVotesPerIdentityInput value={1} errors={[]} onChange={jest.fn()} />
    );

    expect(screen.getByLabelText("Vote cap per identity")).toHaveValue(1);
    expect(
      screen.getByText(
        "Optional. Leave blank to use each identity's full voting power. Set 1 for one identity = one vote."
      )
    ).toBeInTheDocument();
  });

  it("sends null when blank", () => {
    const onChange = jest.fn();
    render(
      <MaxVotesPerIdentityInput value={1} errors={[]} onChange={onChange} />
    );

    fireEvent.change(screen.getByLabelText("Vote cap per identity"), {
      target: { value: "" },
    });

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it.each([
    ["0", 0],
    ["-1", -1],
    ["1.5", 1.5],
  ])("sends invalid non-blank value %s to validation", (value, expected) => {
    const onChange = jest.fn();
    render(
      <MaxVotesPerIdentityInput value={1} errors={[]} onChange={onChange} />
    );

    fireEvent.change(screen.getByLabelText("Vote cap per identity"), {
      target: { value },
    });

    expect(onChange).toHaveBeenCalledWith(expected);
  });

  it("updates a polite error region and preserves input help", () => {
    const onChange = jest.fn();
    const valid = (
      <MaxVotesPerIdentityInput value={1} errors={[]} onChange={onChange} />
    );
    const { rerender } = render(valid);
    const setting = screen.getByTestId(
      "max-votes-per-identity-per-drop-setting"
    );
    const live = setting.querySelector('[aria-live="polite"]');
    expect(live).toHaveAttribute("aria-atomic", "true");
    expect(live).toBeEmptyDOMElement();
    rerender(
      <MaxVotesPerIdentityInput
        value={null}
        errors={[
          CREATE_WAVE_VALIDATION_ERROR.MAX_VOTES_PER_IDENTITY_PER_DROP_INVALID,
        ]}
        onChange={onChange}
      />
    );
    const input = screen.getByLabelText("Vote cap per identity");
    expect(live).toHaveTextContent("Enter a whole number greater than 0.");
    expect(input).toHaveAccessibleDescription(
      /^Enter a whole number greater than 0\. Optional\./
    );

    expect(
      screen.getByText("Enter a whole number greater than 0.")
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "max-votes-per-identity-per-drop-error max-votes-per-identity-per-drop-help"
    );

    rerender(valid);
    expect(live).toBeInTheDocument();
    expect(live).toBeEmptyDOMElement();
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "max-votes-per-identity-per-drop-help"
    );
  });
});
