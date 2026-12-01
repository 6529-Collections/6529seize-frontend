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
const savedPhotos = [
  { id: 1, contract: scope.contract, card_id: 581, link: first },
  { id: 2, contract: scope.contract, card_id: 581, link: second },
];

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchAllPages).mockResolvedValue(savedPhotos);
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

it("saves an explicitly empty gallery without uploading", async () => {
  jest.mocked(commonApiPost).mockResolvedValueOnce({ success: true });
  await expect(
    saveDistributionPhotos({
      ...scope,
      photos: [],
      expectedLinks: [first, second],
    })
  ).resolves.toEqual([]);
  expect(axios.put).not.toHaveBeenCalled();
  expect(commonApiPost).toHaveBeenCalledWith({
    endpoint: "distribution_photos/contract/581/complete",
    body: { photos: [] },
  });
});

it("leaves a changed gallery intact when clearing", async () => {
  jest.mocked(fetchAllPages).mockResolvedValueOnce(savedPhotos.toReversed());
  await expect(
    saveDistributionPhotos({
      ...scope,
      photos: [],
      expectedLinks: [first, second],
    })
  ).rejects.toBeInstanceOf(DistributionPhotosChangedError);
  expect(commonApiPost).not.toHaveBeenCalled();
});

it("stops uploading before the next photo if an upload fails", async () => {
  const firstFile = new File(["one"], "first.png", { type: "image/png" });
  const nextFile = new File(["two"], "second.png", { type: "image/png" });
  jest.mocked(commonApiPost).mockResolvedValueOnce({
    upload_url: "https://example.test/upload",
    media_url: replacement,
  });
  jest.mocked(axios.put).mockRejectedValueOnce(new Error("Upload failed"));

  await expect(
    saveDistributionPhotos({
      ...scope,
      photos: [firstFile, nextFile],
      expectedLinks: [first, second],
    })
  ).rejects.toThrow("Upload failed");
  expect(commonApiPost).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(fetchAllPages).not.toHaveBeenCalled();
});
