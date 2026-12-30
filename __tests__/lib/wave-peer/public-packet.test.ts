import {
  isValidPublicText,
  readPublicPost,
} from "@/lib/wave-peer/public-packet";
import { installNodeWebCrypto } from "../device-signing/device-signing-test-utils";
import { publicFixture, clock, message } from "./public-fixture";

beforeAll(installNodeWebCrypto);
const now = () => clock;

describe("signed peer Posts", () => {
  it("requires a current scoped record, including after async verification", async () => {
    const { view, wallet, sign } = await publicFixture();
    const packet = await sign();
    expect(await readPublicPost(view, packet, now)).toEqual({
      id: packet.event.id,
      author: wallet,
      claimedAt: clock - 1000,
      text: "A local test Post",
    });
    for (const changed of [
      { current: () => false },
      { resolvePrincipal: () => null },
      { includes: () => false },
      { network: "staging.6529.io" },
      { observedAtMs: clock - 60001 },
    ])
      expect(
        await readPublicPost({ ...view, ...changed }, packet, now)
      ).toBeNull();
    let active = true;
    const check = readPublicPost(
      { ...view, current: () => active },
      packet,
      now
    );
    active = false;
    expect(await check).toBeNull();
  });

  it("drops altered envelopes and late or differently scoped signed messages", async () => {
    const { view, sign } = await publicFixture();
    const packet = await sign();
    for (const candidate of [
      { ...packet, unexpected: true },
      { ...packet, event: { ...packet.event, seq: 2 } },
      { ...packet, grant: { ...packet.grant, domain: "staging.6529.io" } },
      { ...packet, grant: { ...packet.grant, scopes: ["post", "edit"] } },
      await sign({ ...message, drop_type: "SUBMISSION" }),
      await sign({ ...message, metadata: [] }),
      await sign(message, clock - 60001),
      await sign(message, clock + 1),
    ])
      expect(await readPublicPost(view, candidate, now)).toBeNull();
    expect(
      await readPublicPost(view, packet, () => packet.grant.expires_at)
    ).toBeNull();
  });

  it.each(["", "\n", "\0", "\ud800", "😺".repeat(513)])(
    "rejects empty, malformed and oversized text",
    (text) => {
      expect(isValidPublicText(text)).toBe(false);
    }
  );
  it("counts encoded bytes at the boundary", () => {
    expect(isValidPublicText("😺".repeat(512))).toBe(true);
  });
});
