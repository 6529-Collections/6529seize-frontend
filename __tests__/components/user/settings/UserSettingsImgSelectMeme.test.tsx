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
