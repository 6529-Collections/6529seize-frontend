import { render, screen } from "@testing-library/react";
import { AboutSigners } from "@/app/museum/network/about/AboutSigners";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

const SAFE = "0x1111111111111111111111111111111111111111";
const SIGNER = "0x2222222222222222222222222222222222222222";
const TX_ID = "OI6-rpJ2C3Ab4HiZRWt5A1SumhjnYigmSPBPX0ICBj8";

function answer(picture: string | null) {
  return {
    ok: true,
    json: async () => ({
      status: "ready",
      report: {
        safe: SAFE,
        threshold: 1,
        block: "100",
        identitiesRead: true,
        signers: [
          {
            address: SIGNER,
            ens: null,
            identity: { handle: "alice", displayName: null, picture },
          },
        ],
        change: null,
      },
    }),
  } as unknown as Response;
}

async function renderWith(picture: string | null) {
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => answer(picture));
  const view = render(<AboutSigners safe={SAFE} />);
  expect(await screen.findByText("alice")).toBeInTheDocument();
  return view;
}

describe("AboutSigners signer picture", () => {
  beforeAll(() => {
    // The component bounds its request with AbortSignal.timeout.
    if (typeof AbortSignal.timeout !== "function") {
      Object.defineProperty(AbortSignal, "timeout", {
        configurable: true,
        value: () => new AbortController().signal,
      });
    }
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    [
      `ipfs://${EXAMPLE_PICTURE_CID}`,
      `https://media.6529.io/ipfs/${EXAMPLE_PICTURE_CID}`,
    ],
    [`ar://${TX_ID}`, `https://media.6529.io/arweave/${TX_ID}`],
  ])("loads %s through the media resolver", async (picture, expected) => {
    const { container } = await renderWith(picture);
    expect(container.querySelector("img")).toHaveAttribute("src", expected);
  });

  it("shows no picture for an address it can't show", async () => {
    const { container } = await renderWith("ipfs://not-a-cid");
    expect(container.querySelector("img")).toBeNull();
  });
});
