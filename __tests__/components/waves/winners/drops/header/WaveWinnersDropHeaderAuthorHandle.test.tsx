import { render, fireEvent, screen } from "@testing-library/react";
import WaveWinnersDropHeaderAuthorHandle from "@/components/waves/winners/drops/header/WaveWinnersDropHeaderAuthorHandle";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, onClick }: any) => (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  ),
}));
jest.mock("@/components/user/utils/UserCICAndLevel", () => ({
  __esModule: true,
  default: ({ level }: any) => <span data-testid="level">{level}</span>,
  UserCICAndLevelSize: { SMALL: "SMALL" },
}));

describe("WaveWinnersDropHeaderAuthorHandle", () => {
  const winner = { drop: { author: { handle: "alice", level: 4 } } } as any;

  it("uses the public profile address when the handle is missing", () => {
    render(
      <WaveWinnersDropHeaderAuthorHandle
        winner={{
          ...winner,
          drop: { author: { handle: null, primary_address: "0x1", level: 4 } },
        }}
      />
    );
    expect(screen.getByRole("link", { name: "0x1" })).toHaveAttribute(
      "href",
      "/0x1"
    );
  });

  it("keeps an anonymous author unlinked", () => {
    render(
      <WaveWinnersDropHeaderAuthorHandle
        winner={{
          ...winner,
          drop: {
            author: {
              handle: null,
              is_anonymous: true,
              primary_address: "0x1",
              level: 4,
            },
          },
        }}
      />
    );
    expect(screen.getByText("Anonymous")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText("0x1")).not.toBeInTheDocument();
  });

  it("renders handle link, level, and stops propagation", () => {
    const stop = jest.fn();
    const { getByText, getByTestId } = render(
      <div onClick={stop}>
        <WaveWinnersDropHeaderAuthorHandle winner={winner} />
      </div>
    );
    const link = getByText("alice");
    expect(link.getAttribute("href")).toBe("/alice");
    expect(getByTestId("level")).toHaveTextContent("4");
    fireEvent.click(link);
    expect(stop).not.toHaveBeenCalled();
  });
});
