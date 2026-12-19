import {
  getMediaType,
  MediaType,
} from "@/components/drops/view/item/content/media/mediaType";

it.each([
  ["image/png", "photo.glb", MediaType.IMAGE],
  ["video/mp4", "video.gltf", MediaType.VIDEO],
  ["audio/mpeg", "music.glb", MediaType.AUDIO],
  ["model/gltf-binary", "model", MediaType.GLB],
  ["model/gltf+json", "model", MediaType.GLB],
  ["application/octet-stream", "model.glb", MediaType.GLB],
  ["", "model.gltf", MediaType.GLB],
  ["text/html", "index.glb", MediaType.GLB],
  ["text/html", "index.html", MediaType.HTML],
  ["", "model.glb?preview=1", MediaType.UNKNOWN],
  ["", "model.GLTF", MediaType.UNKNOWN],
  ["application/pdf", "file.pdf", MediaType.UNKNOWN],
])("classifies %s and %s as %s", (mimeType, url, expected) => {
  expect(getMediaType(mimeType, url)).toBe(expected);
});
