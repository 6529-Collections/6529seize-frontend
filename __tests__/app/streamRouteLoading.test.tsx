import { render, screen } from "@testing-library/react";

import MessagesLoading from "@/components/messages/MessagesRouteLoading";
import { usePathname } from "next/navigation";
import WavesLoading from "@/app/waves/loading";

jest.mock("next/navigation", () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
}));

describe("stream route loading fallbacks", () => {
  const expectedMinHeight =
    "calc(100dvh - var(--stream-route-loading-header-reserve, 0px) - var(--stream-route-loading-bottom-reserve, 0px))";

  beforeEach(() => {
    jest.mocked(usePathname).mockReset().mockReturnValue("/waves");
  });

  it("renders an accessible waves loading state", () => {
    render(<WavesLoading />);

    const shell = screen.getByTestId("stream-route-loading-shell");

    expect(
      screen.getByRole("status", { name: "Loading waves" })
    ).toBeInTheDocument();
    expect(shell).toBeInTheDocument();
    expect(shell.querySelector("aside")).toBeNull();
  });

  it("reserves the full viewport for one inbox on Messages", () => {
    jest.mocked(usePathname).mockReturnValueOnce("/messages");
    const { container } = render(<MessagesLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading messages");
    expect(status).toHaveClass("tw-sr-only");
    expect(container.firstElementChild?.getAttribute("style")).toContain(
      expectedMinHeight
    );
    expect(
      container.querySelectorAll('[data-messages-skeleton="inbox"]')
    ).toHaveLength(1);
    expect(
      container.querySelector('[data-messages-skeleton="rows"]')
    ).toHaveClass("motion-safe:tw-animate-pulse");
    expect(
      container.querySelector('[data-messages-skeleton="chat"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-messages-skeleton="compose"]')
    ).toBeNull();
  });

  it.each([
    ["/messages/encrypted/0x" + "c".repeat(64), "chat"],
    ["/messages/new", "compose"],
    ["/messages/encrypted/new", "compose"],
  ])("matches the landing layout for %s", (path, kind) => {
    jest.mocked(usePathname).mockReturnValue(path);
    const { container, rerender } = render(<MessagesLoading />);
    const inbox = container.querySelector('[data-messages-skeleton="inbox"]');
    expect(inbox?.parentElement).toHaveClass(
      "tw-hidden",
      "lg:tw-block",
      "tw-w-80"
    );
    expect(
      container.querySelector('[data-messages-skeleton="' + kind + '"]')
    ).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    rerender(<MessagesLoading native />);
    expect(
      container.querySelector('[data-messages-skeleton="inbox"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-messages-skeleton="' + kind + '"]')
    ).toBeInTheDocument();
  });

  it("uses layout-owned header and bottom reserves for route loading height", () => {
    render(<WavesLoading />);

    const shell = screen.getByTestId("stream-route-loading-shell");
    const shellBody = shell.firstElementChild?.nextElementSibling;

    expect(shell).not.toHaveClass("tw-min-h-[calc(100dvh-85px)]");
    expect(shell.getAttribute("style")).toContain(expectedMinHeight);
    expect(shellBody).not.toHaveClass("tw-min-h-[calc(100dvh-85px)]");
    expect(shellBody?.getAttribute("style")).toContain(expectedMinHeight);
  });
});
