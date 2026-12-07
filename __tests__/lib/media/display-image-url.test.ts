import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";
import { toDisplayImageUrl } from "@/lib/media/display-image-url";

const RESOLVER = "https://media.6529.io";
const INLINE = "data:image/png;base64,iVBORw0KGgo=";

describe("toDisplayImageUrl", () => {
  it.each([
    [INLINE, INLINE],
    [` ${INLINE} `, INLINE],
    ["DATA:IMAGE/GIF;base64,R0lGOD", "DATA:IMAGE/GIF;base64,R0lGOD"],
    ["/avatar.png", "/avatar.png"],
    ["/images/pfp/avatar.webp?v=2", "/images/pfp/avatar.webp?v=2"],
  ])("keeps a picture the page itself can show: %s", (value, expected) => {
    expect(toDisplayImageUrl(value, RESOLVER)).toBe(expected);
  });

  it("resolves IPFS addresses as toLoadableImageUrl does", () => {
    expect(toDisplayImageUrl(`ipfs://${EXAMPLE_PICTURE_CID}`, RESOLVER)).toBe(
      `${RESOLVER}/ipfs/${EXAMPLE_PICTURE_CID}`
    );
  });

  it.each([
    null,
    undefined,
    "  ",
    "//evil.example/avatar.png",
    "/\\evil.example/avatar.png",
    "avatar.png",
    "data:text/html,<p>hi</p>",
    "blob:https://6529.io/0f0e0d0c",
    "http://example.com/avatar.png",
    "ipfs://not-a-cid",
  ])("gives null for a value the page shouldn't show: %p", (value) => {
    expect(toDisplayImageUrl(value, RESOLVER)).toBeNull();
  });
});
