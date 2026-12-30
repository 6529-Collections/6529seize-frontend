import {
  multiPartAttachmentUpload,
  multiPartUpload,
} from "@/components/waves/create-wave/services/multiPartUpload";

jest.mock("@/services/uploads/multipartUploadCore", () => {
  throw new Error("Unable to load upload transport");
});

it("validates attachments without loading the upload transport", async () => {
  const file = new File(["text"], "notes.txt", { type: "text/plain" });
  await expect(multiPartAttachmentUpload({ file })).rejects.toThrow(
    "File type not supported."
  );
});

it("reports a transport load failure without claiming upload progress", async () => {
  const onProgress = jest.fn();
  const media = new File(["image"], "example.png", { type: "image/png" });
  const attachment = new File(["data"], "example.csv", { type: "text/csv" });

  await expect(
    multiPartUpload({ file: media, path: "wave", onProgress })
  ).rejects.toThrow("Unable to load upload transport");
  await expect(
    multiPartAttachmentUpload({ file: attachment, onProgress })
  ).rejects.toThrow("Unable to load upload transport");
  expect(onProgress).not.toHaveBeenCalled();
});
