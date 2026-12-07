import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";
import { toDisplayImageUrl } from "@/lib/media/display-image-url";

const RESOLVER = "https://media.6529.io";
const INLINE = "data:image/png;base64,iVBORw0KGgo=";

describe("toDisplayImageUrl", () => {
  it.each([
    [INLINE, INLINE],
    [` ${INLINE} `, INLINE],
    ["/avatar.png", "/avatar.png"],
    ["/images/pfp/avatar.webp", "/images/pfp/avatar.webp"],
  ])("keeps a picture the page itself can show: %s", (value, expected) => {
    expect(toDisplayImageUrl(value, RESOLVER)).toBe(expected);
  });

  it.each([
    ["DATA:IMAGE/GIF;base64,R0lGOD", "data:IMAGE/GIF;base64,R0lGOD"],
    ["Data:image/png;base64,iVBORw0KGgo=", INLINE],
  ])(
    "writes an inline picture's scheme in lower case: %s",
    (value, expected) => {
      expect(toDisplayImageUrl(value, RESOLVER)).toBe(expected);
    }
  );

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
    "/\t/evil.example/avatar.png",
    "/avatar\n.png",
    "/avatar\r.png",
    "/avatar.png?v=2",
    "avatar.png",
    "data:text/html,<p>hi</p>",
    "blob:https://6529.io/0f0e0d0c",
    "http://example.com/avatar.png",
    "ipfs://not-a-cid",
  ])("gives null for a value the page shouldn't show: %p", (value) => {
    expect(toDisplayImageUrl(value, RESOLVER)).toBeNull();
  });
});
