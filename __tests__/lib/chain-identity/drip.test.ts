import type { Config } from "wagmi";
import { requestDrip } from "@/lib/chain-identity/drip";
import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import { signWalletMessage } from "@/lib/chain-identity/signers";

jest.mock("@/lib/chain-identity/signers", () => ({
  signWalletMessage: jest.fn(),
}));

const address = "0x00000000000000000000000000000000000000aa";
const config = {} as Config;
const id = `0x${"ab".repeat(32)}` as const;

afterEach(() => {
  jest.restoreAllMocks();
});

it("does not send after the editor closes during the signature", async () => {
  const controller = new AbortController();
  const send = jest.spyOn(chainGateway, "postDrip").mockResolvedValue({});
  jest.mocked(signWalletMessage).mockImplementationOnce(async () => {
    controller.abort();
    return "0x01" as const;
  });
  await expect(
    requestDrip(config, address, controller.signal)
  ).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});

it("follows only a transfer to the wallet that signed", async () => {
  jest.mocked(signWalletMessage).mockResolvedValue("0x01");
  const send = jest
    .spyOn(chainGateway, "postDrip")
    .mockResolvedValueOnce({ tx_id: id, to: "0x02" })
    .mockResolvedValueOnce({ tx_id: id })
    .mockResolvedValueOnce({ tx_id: id, to: address });
  for (const txId of [null, null, id]) {
    await expect(requestDrip(config, address)).resolves.toEqual({
      kind: "sent",
      txId,
    });
  }
  expect(send).toHaveBeenCalledTimes(3);
});

it.each([
  [409, "already"],
  [429, "limited"],
  [503, "unavailable"],
] as const)("does not repeat on %i", async (status, kind) => {
  jest.mocked(signWalletMessage).mockResolvedValue("0x01");
  const send = jest
    .spyOn(chainGateway, "postDrip")
    .mockRejectedValue(new ChainGatewayError(status, "refused", "refused"));
  await expect(requestDrip(config, address)).resolves.toEqual({ kind });
  expect(send).toHaveBeenCalledTimes(1);
});
