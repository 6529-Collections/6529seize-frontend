import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import UserSettingsUsername from "@/components/user/settings/UserSettingsUsername";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const lookup = jest.mocked(commonApiFetch);

function UsernameForm() {
  const [name, setName] = useState("alice");
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(false);
  return (
    <form>
      <UserSettingsUsername
        label="Name"
        userName={name}
        originalUsername="alice"
        setUserName={setName}
        setIsAvailable={setAvailable}
        setIsLoading={setLoading}
      />
      <button type="submit" disabled={loading || !available}>
        Save
      </button>
    </form>
  );
}

describe("UserSettingsUsername", () => {
  beforeEach(() => {
    lookup.mockReset();
  });

  it("checks a changed name and clears stale availability as soon as it changes again", async () => {
    const user = userEvent.setup();
    lookup.mockResolvedValueOnce({ available: true, message: "Available" });
    lookup.mockResolvedValueOnce({
      available: false,
      message: "Already taken",
    });
    render(<UsernameForm />);
    const input = screen.getByRole("textbox", { name: "Name" });
    const save = screen.getByRole("button", { name: "Save" });
    expect(lookup).not.toHaveBeenCalled();
    await user.type(input, "1");
    expect(input).toHaveValue("alice1");
    expect(await screen.findByText("Available")).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: "profiles/alice1/availability" })
    );
    await waitFor(() => expect(save).toBeEnabled());

    await user.type(input, "2");
    expect(input).toHaveAttribute("aria-busy", "true");
    expect(save).toBeDisabled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await screen.findByText("Already taken");
    expect(input).toHaveAccessibleDescription("Already taken");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(save).toBeDisabled();
  });

  it("announces a failed check and lets a keyboard user retry the same draft", async () => {
    const user = userEvent.setup();
    lookup.mockRejectedValueOnce(new Error("internal detail"));
    lookup.mockResolvedValueOnce({ available: true, message: "Available" });
    render(<UsernameForm />);
    const input = screen.getByRole("textbox");
    const save = screen.getByRole("button", { name: "Save" });
    await user.tab();
    await user.keyboard("{End}1");
    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't complete this request."
    );
    expect(input).toHaveAccessibleDescription(
      "Couldn't complete this request."
    );
    expect(input).toHaveAttribute("aria-busy", "false");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).toHaveFocus();
    expect(save).toBeDisabled();
    await user.tab();
    expect(retry).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(input).toHaveFocus();
    expect(input).toHaveValue("alice1");
    expect(save).toBeDisabled();
    await screen.findByText("Available");
    expect(input).toHaveAccessibleDescription("Available");
    await waitFor(() => expect(save).toBeEnabled());
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument();
  });

  it("ignores a late success for a previous name even if the request ignores cancellation", async () => {
    const user = userEvent.setup();
    let finish!: (value: { available: boolean; message: string }) => void;
    const late = new Promise<{ available: boolean; message: string }>(
      (resolve) => {
        finish = resolve;
      }
    );
    lookup.mockReturnValueOnce(late);
    lookup.mockResolvedValueOnce({
      available: false,
      message: "Already taken",
    });
    render(<UsernameForm />);
    const input = screen.getByRole("textbox");
    await user.type(input, "1");
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    const signal = lookup.mock.calls[0]?.[0].signal;
    await user.type(input, "2");
    expect(signal?.aborted).toBe(true);
    await screen.findByText("Already taken");
    await act(async () => {
      finish({ available: true, message: "Available" });
      await late;
    });
    expect(input).toHaveAccessibleDescription("Already taken");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.clear(input);
    expect(input).toHaveAttribute("aria-busy", "false");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
