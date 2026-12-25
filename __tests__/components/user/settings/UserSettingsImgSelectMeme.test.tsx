import UserSettingsImgSelectMeme from "@/components/user/settings/UserSettingsImgSelectMeme";
import type { ApiMemesLite } from "@/generated/models/ApiMemesLite";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("UserSettingsImgSelectMeme", () => {
  const memes: ApiMemesLite[] = [
    {
      id: 1,
      name: "First",
      animation: null,
      contract: "",
      icon: null,
      image: null,
      scaled: null,
      thumbnail: null,
    },
    {
      id: 2,
      name: "Second",
      animation: null,
      contract: "",
      icon: null,
      image: null,
      scaled: null,
      thumbnail: null,
    },
  ];

  it("dismisses results before the editor and lets typing reopen them", async () => {
    const user = userEvent.setup();
    const onMeme = jest.fn();
    const onKeyDown = jest.fn();
    render(
      <div onKeyDown={onKeyDown}>
        <UserSettingsImgSelectMeme memes={memes} onMeme={onMeme} />
      </div>
    );
    const input = screen.getByRole("textbox");
    await user.click(input);
    await user.tab();
    expect(screen.getByRole("button", { name: "#1 First" })).toHaveFocus();
    onKeyDown.mockClear();
    await user.keyboard("{Escape}");
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    expect(input).not.toHaveAttribute("aria-controls");
    expect(onMeme).not.toHaveBeenCalled();
    await user.keyboard("Second");
    expect(input).toHaveAttribute("aria-controls", "meme-search-results");
    await user.keyboard("{Escape}");
    expect(input).not.toHaveAttribute("aria-controls");
    onKeyDown.mockClear();
    await user.keyboard("{Escape}");
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it("reports no matches only after Memes load and clears the message on a match", async () => {
    const user = userEvent.setup();
    const onMeme = jest.fn();
    const { rerender } = render(
      <UserSettingsImgSelectMeme memes={[]} onMeme={onMeme} />
    );
    const input = screen.getByRole("textbox", { name: "Select Meme" });
    await user.type(input, "Missing");
    expect(screen.queryByText("No results")).not.toBeInTheDocument();

    rerender(<UserSettingsImgSelectMeme memes={memes} onMeme={onMeme} />);
    expect(screen.getByRole("status")).toHaveTextContent("No results");
    expect(input).toHaveFocus();
    await user.clear(input);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("list", { name: "Select Meme" })).toBeVisible();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onMeme).toHaveBeenCalledWith(memes[0]);
    expect(input).toHaveFocus();
    expect(input).not.toHaveAttribute("aria-controls");
  });

  it("filters memes and selects one", async () => {
    const onMeme = jest.fn();
    render(<UserSettingsImgSelectMeme memes={memes} onMeme={onMeme} />);
    const input = screen.getByPlaceholderText("Search");
    expect(input).not.toHaveAttribute("aria-controls");
    await userEvent.click(input);
    expect(input).toHaveAttribute("aria-controls", "meme-search-results");
    expect(document.getElementById("meme-search-results")).toBeInTheDocument();
    await userEvent.type(input, "Second");
    const option = await screen.findByText("#2 Second");
    await userEvent.click(option);
    expect(onMeme).toHaveBeenCalledWith(memes[1]);
    expect(input).not.toHaveAttribute("aria-controls");
  });
});
