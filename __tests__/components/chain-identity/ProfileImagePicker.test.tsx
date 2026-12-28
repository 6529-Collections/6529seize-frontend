import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import ProfileImagePicker, {
  useProfileImagePreview,
} from "@/components/chain-identity/ProfileImagePicker";
import { prepareImage } from "@/lib/identity-content/prepareImage";
import { pinImage } from "@/lib/identity-content/publication";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";

jest.mock("@/lib/identity-content/prepareImage", () => ({
  prepareImage: jest.fn(),
}));
jest.mock("@/lib/identity-content/publication", () => ({
  pinImage: jest.fn(),
}));
jest.mock("@/hooks/useObjectUrl", () => ({
  useObjectUrl: (blob: Blob | null) => (blob ? "blob:fixture" : null),
}));

it("only uploads the latest preview after two out-of-order image reads", async () => {
  let finish!: (result: Blob) => void;
  const older = new Promise<Blob>((resolve) => {
    finish = resolve;
  });
  const preview = (value: number) =>
    ({
      arrayBuffer: async () => new Uint8Array([value]).buffer,
    }) as unknown as Blob;
  jest
    .mocked(prepareImage)
    .mockReturnValueOnce(older)
    .mockResolvedValueOnce(preview(2));
  jest.mocked(pinImage).mockResolvedValue("cid");
  const onStored = jest.fn();
  const context = {
    identity: {} as ChainIdentity,
    wallet: "0x01",
    locale: "en-US",
  } as const;
  function Picker() {
    const image = useProfileImagePreview();
    return (
      <ProfileImagePicker
        image={image}
        context={context}
        field="avatar"
        onStored={onStored}
        onBusy={jest.fn()}
      />
    );
  }
  render(<Picker />);
  const input = screen.getByLabelText("Identity picture");
  for (const name of ["old.png", "new.png"])
    fireEvent.change(input, { target: { files: [new File([], name)] } });
  const upload = await screen.findByRole("button", {
    name: "Upload picture to IPFS",
  });
  await act(async () => {
    finish(preview(1));
    await older;
  });
  expect(pinImage).not.toHaveBeenCalled();
  fireEvent.click(upload);
  await waitFor(() => expect(onStored).toHaveBeenCalledWith("cid"));
  expect(pinImage).toHaveBeenCalledWith(context, new Uint8Array([2]));
});
