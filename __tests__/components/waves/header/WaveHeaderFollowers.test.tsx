import type { ApiWave } from "@/generated/models/ApiWave";
import { loadLocaleMessages } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WaveHeaderFollowers from "@/components/waves/header/WaveHeaderFollowers";

describe("WaveHeaderFollowers", () => {
  it("displays follower count and handles click", async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    render(
      <WaveHeaderFollowers
        wave={{ metrics: { subscribers_count: 5 } } as ApiWave}
        onFollowersClick={onClick}
      />
    );
    expect(screen.getByText("5")).toBeInTheDocument();
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalled();
  });
});

it("uses the selected locale for large follower counts and preserves the zero placeholder", async () => {
  await loadLocaleMessages("de-DE");
  const languages = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["de-DE"]);
  try {
    const followers = (count: number) => (
      <WaveHeaderFollowers
        wave={{ metrics: { subscribers_count: count } } as ApiWave}
        onFollowersClick={jest.fn()}
      />
    );
    const { rerender } = render(followers(12345));
    expect(screen.getByText("12.345")).toBeInTheDocument();
    rerender(followers(0));
    expect(screen.getByText("-")).toBeInTheDocument();
  } finally {
    languages.mockRestore();
  }
});
