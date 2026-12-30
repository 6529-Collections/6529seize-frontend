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
  expect(screen.getByText("Poster")).toBeVisible();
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

it("reads the on-chain poster only once while the HTML viewer waits for consent", async () => {
  const { AbiCoder } = await import("ethers");
  const original = globalThis.fetch;
  const mockRead = jest.fn(async (_url: unknown, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    const animation = body.params[0].data.includes(
      "616e696d6174696f6e5f75726c"
    );
    const raw = animation ? "<button>Play</button>" : "<svg></svg>";
    const result = AbiCoder.defaultAbiCoder().encode(["string"], [raw]);
    let seen = false;
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            if (seen) return { done: true };
            seen = true;
            return {
              done: false,
              value: new TextEncoder().encode(JSON.stringify({ result })),
            };
          },
        }),
      },
    };
  });
  Object.assign(globalThis, { fetch: mockRead });
  try {
    const poster = (
      <EthereumArtwork
        {...props}
        label="Chain poster"
        request={{ ...request, field: "image", uri: "onchain:image/svg+xml" }}
      />
    );
    const { container } = render(
      <EthereumArtwork
        {...props}
        fallback={poster}
        request={{ ...request, uri: "onchain:text/html" }}
      />
    );
    expect(await screen.findByRole("button")).toBeVisible();
    expect(
      await screen.findByRole("img", { name: "Chain poster" })
    ).toBeVisible();
    expect(container.querySelector("iframe")).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(2);
  } finally {
    globalThis.fetch = original;
  }
});
