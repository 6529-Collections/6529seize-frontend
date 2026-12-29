import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import EthereumArtwork from "@/components/nft-image/EthereumArtwork";
import type { ArtworkRequest } from "@/lib/media/ethereum-artwork";
import { TextDecoder, TextEncoder } from "node:util";

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false }),
}));
jest.mock("@/hooks/useFullScreenSupported", () => ({
  useFullScreenSupported: () => false,
}));
const request: ArtworkRequest = {
  contract: "0x" + "1".repeat(40),
  token: "1",
  field: "animation_url",
  uri: "data:text/html,%3Cbutton%3EPlay%3C%2Fbutton%3E",
};
const props = { request, label: "Test art", fallback: <span>Poster</span> };

beforeAll(() => {
  Object.assign(globalThis, { TextDecoder, TextEncoder });
  Reflect.deleteProperty(globalThis, "IntersectionObserver");
});
it("requires a new deliberate action for each token and never links the source", async () => {
  const { container, rerender } = render(<EthereumArtwork {...props} />);
  const button = await screen.findByRole("button");
  expect(container.querySelector("iframe")).toBeNull();
  fireEvent.click(button);
  await waitFor(() =>
    expect(container.querySelector("iframe")).toBeInTheDocument()
  );
  const frame = container.querySelector("iframe");
  expect(screen.getByRole("group")).toHaveFocus();
  expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  expect(frame).toHaveAttribute("referrerpolicy", "no-referrer");
  expect(frame).not.toHaveAttribute("src");
  expect(frame?.srcdoc).toContain("connect-src 'none'");
  expect(frame?.srcdoc).toContain("<button>Play</button>");
  expect(screen.queryByRole("link")).toBeNull();
  rerender(<EthereumArtwork {...props} request={{ ...request, token: "2" }} />);
  expect(container.querySelector("iframe")).toBeNull();
  expect(await screen.findByRole("button")).toBeInTheDocument();
});
it("releases object URLs on replacement and keeps marketplace previews passive", async () => {
  const create = jest.fn(() => "blob:https://example.org/123");
  const revoke = jest.fn();
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
  const { container, rerender } = render(
    <EthereumArtwork
      {...props}
      request={{ ...request, uri: "data:audio/mpeg;base64,YWJj" }}
    />
  );
  await waitFor(() =>
    expect(container.querySelector("audio")).toHaveAttribute("src", create())
  );
  rerender(<EthereumArtwork {...props} passive />);
  expect(revoke).toHaveBeenCalledWith("blob:https://example.org/123");
  expect(screen.getByText("Poster")).toBeInTheDocument();
  expect(container.querySelector("iframe, audio")).toBeNull();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(container.querySelector("iframe, button, audio")).toBeNull();
});
