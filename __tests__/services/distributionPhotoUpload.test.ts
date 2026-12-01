import { fetchAllPages } from "@/services/6529api";
import { commonApiPost } from "@/services/api/common-api";
import {
  DistributionPhotosChangedError,
  saveDistributionPhotos,
} from "@/services/distribution/distributionPhotoUpload";
import axios from "axios";

jest.mock("@/services/6529api", () => ({ fetchAllPages: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn() }));
jest.mock("@/services/uploads/multipartUploadCore", () => ({
  getApiMediaUploadMimeType: jest.fn(() => "image/png"),
  multipartUploadCore: jest.fn(),
}));
jest.mock("axios", () => ({ put: jest.fn() }));

const first = "https://example.test/first.png";
const second = "https://example.test/second.png";
const replacement = "https://example.test/replacement.png";
const scope = { contract: "contract", tokenId: "581" };

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(fetchAllPages)
    .mockResolvedValue([{ link: first }, { link: second }]);
});

it("uploads only the new file and commits the ordered list", async () => {
  const file = new File(["photo"], "new.png", { type: "image/png" });
  jest
    .mocked(commonApiPost)
    .mockResolvedValueOnce({
      upload_url: "https://example.test/upload",
      media_url: replacement,
    })
    .mockResolvedValueOnce({ success: true });

  await expect(
    saveDistributionPhotos({
      ...scope,
      photos: [first, file],
      expectedLinks: [first, second],
    })
  ).resolves.toEqual([first, replacement]);
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(commonApiPost).toHaveBeenLastCalledWith({
    endpoint: "distribution_photos/contract/581/complete",
    body: { photos: [{ media_url: first }, { media_url: replacement }] },
  });
});

it("removes a photo by saving the remaining URLs without uploading", async () => {
  jest.mocked(commonApiPost).mockResolvedValueOnce({ success: true });
  await saveDistributionPhotos({
    ...scope,
    photos: [second],
    expectedLinks: [first, second],
  });
  expect(axios.put).not.toHaveBeenCalled();
  expect(commonApiPost).toHaveBeenCalledWith({
    endpoint: "distribution_photos/contract/581/complete",
    body: { photos: [{ media_url: second }] },
  });
});

it("leaves a changed gallery intact and rejects clearing a gallery", async () => {
  jest
    .mocked(fetchAllPages)
    .mockResolvedValueOnce([{ link: second }, { link: first }]);
  await expect(
    saveDistributionPhotos({
      ...scope,
      photos: [second],
      expectedLinks: [first, second],
    })
  ).rejects.toBeInstanceOf(DistributionPhotosChangedError);
  await expect(
    saveDistributionPhotos({
      ...scope,
      photos: [],
      expectedLinks: [first, second],
    })
  ).rejects.toThrow("Cannot save an empty photo list");
  expect(commonApiPost).not.toHaveBeenCalled();
});
