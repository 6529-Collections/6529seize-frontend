export enum MediaType {
  IMAGE = "IMAGE",
  VIDEO = "VIDEO",
  AUDIO = "AUDIO",
  GLB = "GLB",
  HTML = "HTML",
  UNKNOWN = "UNKNOWN",
}

export function getMediaType(mimeType: string, url: string): MediaType {
  if (mimeType.includes("image")) {
    return MediaType.IMAGE;
  }
  if (mimeType.includes("video")) {
    return MediaType.VIDEO;
  }
  if (mimeType.includes("audio")) {
    return MediaType.AUDIO;
  }
  if (
    mimeType === "model/gltf-binary" ||
    mimeType === "model/gltf+json" ||
    url.endsWith(".glb") ||
    url.endsWith(".gltf")
  ) {
    return MediaType.GLB;
  }
  if (mimeType === "text/html") {
    return MediaType.HTML;
  }
  return MediaType.UNKNOWN;
}
