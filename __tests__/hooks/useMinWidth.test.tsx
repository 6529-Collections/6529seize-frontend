import { act, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { useMinWidth } from "@/hooks/useMinWidth";

// jest.setup.js mocks this hook for every other suite.
jest.unmock("@/hooks/useMinWidth");

// Answers min-width queries from a viewport width, as a browser does.
const installViewport = (initialWidth: number) => {
  let viewport = initialWidth;
  const listeners = new Set<() => void>();
  const matchMedia = jest.fn((query: string) => {
    const minWidth = Number(/min-width: (\d+)px/.exec(query)?.[1]);
    return {
      media: query,
      get matches() {
        return viewport >= minWidth;
      },
      addEventListener: (_type: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        listeners.delete(listener),
    };
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: matchMedia,
  });
  return {
    listeners,
    matchMedia,
    resize: (width: number) =>
      act(() => {
        viewport = width;
        listeners.forEach((listener) => listener());
      }),
  };
};

const originalMatchMedia = window.matchMedia;
afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

function Probe({ width }: { readonly width: number }) {
  return <output>{String(useMinWidth(width))}</output>;
}

it.each([
  [1024, 1023, "false"],
  [1024, 1024, "true"],
  [768, 767, "false"],
  [768, 768, "true"],
])("at %ipx, a %ipx viewport gives %s", (width, viewport, expected) => {
  installViewport(viewport);

  render(<Probe width={width} />);

  expect(screen.getByRole("status")).toHaveTextContent(expected);
});

it("follows a resize across the edge in both directions", () => {
  const viewport = installViewport(1023);
  render(<Probe width={1024} />);

  viewport.resize(1024);
  expect(screen.getByRole("status")).toHaveTextContent("true");
  viewport.resize(1023);
  expect(screen.getByRole("status")).toHaveTextContent("false");
});

it("adds one listener, not one per render, and removes it on unmount", () => {
  const viewport = installViewport(1200);
  const { rerender, unmount } = render(<Probe width={1024} />);
  const queries = viewport.matchMedia.mock.calls.length;

  rerender(<Probe width={1024} />);
  rerender(<Probe width={1024} />);

  expect(viewport.listeners.size).toBe(1);
  expect(viewport.matchMedia).toHaveBeenCalledTimes(queries);
  unmount();
  expect(viewport.listeners.size).toBe(0);
});

it("hydrates a wide viewport without a mismatch", async () => {
  installViewport(1200);
  const container = document.createElement("div");
  container.innerHTML = renderToString(<Probe width={1024} />);
  expect(container).toHaveTextContent("false");
  const onRecoverableError = jest.fn();

  await act(async () => {
    hydrateRoot(container, <Probe width={1024} />, { onRecoverableError });
  });

  expect(container).toHaveTextContent("true");
  expect(onRecoverableError).not.toHaveBeenCalled();
});
