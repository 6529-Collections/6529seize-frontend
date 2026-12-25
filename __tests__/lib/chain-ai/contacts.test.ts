/**
 * @jest-environment node
 */
import {
  contactBytes,
  contactsRefusal,
  contactText,
  CONTACTS_MOST,
} from "@/lib/chain-ai/contacts";
import { AI_FAMILY } from "@/lib/chain/codec/families/ai";

/**
 * A provider's contacts in the five forms the 6529 chain takes, typed and
 * read back. The bytes are the chain spec's AI vectors: its five example
 * contacts, and the contacts its PROVIDER_REGISTER vectors take and
 * refuse. The onion example's name is the base32 of its 35 bytes.
 */

const ONION_NAME = "2kn6qiyo65w644aybqhbwci4s2cbux3ghj3ckdkyvwvva5qh64njnoad";
const ONION_KEY =
  "d29be8230ef76dee70180c0e1b091c96841a5f663a76250d58adab507607f71a96b803";

/** The spec's example of each form: its text, its bytes, its length. */
const FORMS: readonly (readonly [string, string, number])[] = [
  [`/onion3/${ONION_NAME}:4529`, `0xbd03${ONION_KEY}11b1`, 39],
  ["/ip4/192.0.2.10/tcp/4529", "0x04c000020a0611b1", 8],
  [
    "/ip6/2001:db8::10/tcp/4529",
    "0x2920010db8000000000000000000000010" + "0611b1",
    20,
  ],
  ["/ip4/192.0.2.10/udp/4529/quic-v1", "0x04c000020a910211b1cd03", 11],
  [
    "/ip6/2001:db8::10/udp/4529/quic-v1",
    "0x2920010db8000000000000000000000010" + "910211b1cd03",
    23,
  ],
];

describe("a provider's contacts", () => {
  it.each(FORMS)(
    "write %s as the spec's example bytes, and read them back",
    (text, bytes, length) => {
      expect(contactBytes(text)).toBe(bytes);
      expect((bytes.length - 2) / 2).toBe(length);
      expect(contactText(bytes)).toBe(text);
    }
  );

  it("take a contact as pasted: spaces around it, either case, an IPv6 address written out", () => {
    expect(contactBytes(`  /ONION3/${ONION_NAME.toUpperCase()}:4529\n`)).toBe(
      `0xbd03${ONION_KEY}11b1`
    );
    expect(contactBytes("/ip6/2001:0DB8:0:0:0:0:0:0010/tcp/4529")).toBe(
      FORMS[2]?.[1]
    );
    expect(contactText("0x04C000020A0611B1")).toBe("/ip4/192.0.2.10/tcp/4529");
  });

  it.each([
    // onion3
    [`/onion3/${ONION_NAME.slice(1)}:4529`, "a name one character short"],
    [`/onion3/${ONION_NAME.slice(0, -1)}1:4529`, "a character outside base32"],
    [`/onion3/${ONION_NAME.slice(0, -1)}c:4529`, "version 2"],
    [`/onion3/${ONION_NAME}:0`, "port 0"],
    [`/onion3/${ONION_NAME}`, "no port"],
    [`/onion3/${ONION_NAME}:4529:1`, "two ports"],
    [`/onion3/${ONION_NAME}.onion:4529`, "a .onion name"],
    // ip4 and tcp
    ["/ip4/192.0.2.256/tcp/4529", "a number past 255"],
    ["/ip4/192.0.2/tcp/4529", "three numbers"],
    ["/ip4/192.0.02.10/tcp/4529", "a leading zero"],
    ["/ip4/192.0.2.10/tcp/04529", "a port with a leading zero"],
    ["/ip4/192.0.2.10/tcp/65536", "a port past 65535"],
    ["/ip4/192.0.2.10/tcp/0", "port 0"],
    ["/ip4/192.0.2.10/tcp/4529/p2p/12D3KooW", "one ending in /p2p"],
    ["/ip4/192.0.2.10/tcp/4529/", "a trailing slash"],
    // ip6 and tcp
    ["/ip6/2001:db8::10::1/tcp/4529", "two runs of ::"],
    ["/ip6/2001:db8:0:0:0:0:0:0:10/tcp/4529", "nine groups"],
    ["/ip6/2001:db8:0:0:0:0:10/tcp/4529", "seven groups and no ::"],
    ["/ip6/::ffff:192.0.2.10/tcp/4529", "a dotted IPv4 tail"],
    ["/ip6/2001:db8::g/tcp/4529", "a group that isn't hex"],
    ["/ip6/2001:db8::12345/tcp/4529", "a group of five digits"],
    ["/ip6/192.0.2.10/tcp/4529", "an IPv4 address"],
    // ip4, udp and quic-v1
    ["/ip4/192.0.2.10/udp/4529/quic", "draft-29 QUIC"],
    ["/ip4/192.0.2.10/udp/4529", "nothing after the port"],
    ["/ip4/192.0.2.10/udp/0/quic-v1", "port 0"],
    // ip6, udp and quic-v1
    ["/ip6/2001:db8::10/udp/4529/quic-v1/", "a trailing slash"],
    ["/ip6/2001:db8::10/udp/4529/quic-v1/webtransport", "more after quic-v1"],
    ["/ip6/2001:db8::10/tcp/4529/quic-v1", "quic-v1 over tcp"],
    // no form at all
    ["", "nothing"],
    ["/dns/a.invalid/tcp/4529", "a DNS name"],
    ["ip4/192.0.2.10/tcp/4529", "no leading slash"],
    ["192.0.2.10:4529", "an address and a port"],
  ])("refuse %s: %s", (text) => {
    expect(contactBytes(text)).toBeNull();
  });

  it.each([
    [
      `0xbd03${ONION_KEY.slice(0, -2)}02` + "11b1",
      "an onion address of version 2",
    ],
    ["0x04c000020a910211b1cc03", "/quic, draft-29 QUIC"],
    ["0x04c000020a910211b1", "/udp with nothing after the port"],
    ["0x04c000020a060000", "port 0"],
    [`0xbd03${ONION_KEY}0000`, "an onion address with port 0"],
    ["0x04c000020a0611b100", "ip4 with a trailing byte"],
    ["0x29c000020a0611b1", "ip6's code before 4 address bytes"],
    ["0x3509612e696e76616c69640611b1", "/dns"],
    ["0x", "empty"],
    [
      "0x04c000020a0611b1a503221220d29be8230ef76dee70180c0e1b091c96841a5f663a76250d58adab507607f71a",
      "one ending in /p2p",
    ],
    ["0x2920010db8000000000000000000000010060000", "ip6 with port 0"],
    ["0x04c000020a0611b", "an odd number of digits"],
  ])("read no form from the bytes the chain refuses: %s (%s)", (bytes) => {
    expect(contactText(bytes)).toBeNull();
  });

  it("read an onion address back as the chain takes it, though its checksum fails", () => {
    const bytes = `0xbd03${ONION_KEY.slice(0, -6)}97b80311b2`;
    const text = contactText(bytes);
    expect(text).toMatch(/^\/onion3\/[a-z2-7]{55}d:4530$/);
    expect(contactBytes(text ?? "")).toBe(bytes);
  });

  it.each([
    ["0:0:0:0:0:0:0:0", "::"],
    ["0:0:0:0:0:0:0:1", "::1"],
    ["1:0:0:0:0:0:0:0", "1::"],
    ["1:0:0:2:0:0:0:3", "1:0:0:2::3"],
    ["1:0:0:2:0:0:3:4", "1::2:0:0:3:4"],
    ["1:0:2:0:3:0:4:0", "1:0:2:0:3:0:4:0"],
    [
      "abcd:ef01:2345:6789:abcd:ef01:2345:6789",
      "abcd:ef01:2345:6789:abcd:ef01:2345:6789",
    ],
  ])(
    "write IPv6 %s back as %s, the longest run of zeros as ::",
    (typed, written) => {
      const bytes = contactBytes(`/ip6/${typed}/tcp/1`);
      expect(bytes).not.toBeNull();
      expect(contactText(bytes ?? "")).toBe(`/ip6/${written}/tcp/1`);
      expect(contactBytes(`/ip6/${written}/tcp/1`)).toBe(bytes);
    }
  );

  it("fit the body: at most three, each at most 64 bytes", () => {
    const contact = AI_FAMILY.ops.PROVIDER_REGISTER.codec.body.fields.find(
      ([name]) => name === "contact"
    )?.[1];
    expect(contact).toEqual({
      kind: "list",
      max: CONTACTS_MOST,
      item: { kind: "bytes", max: 64 },
    });
    expect(Math.max(...FORMS.map(([, , length]) => length))).toBeLessThan(64);
  });
});

describe("a provider's contacts, as the chain checks them in one pass", () => {
  const onion = (port: string) => `0xbd03${ONION_KEY}${port}`;

  it("take the contacts its vectors take", () => {
    expect(
      contactsRefusal([onion("0001"), onion("0002"), onion("0003")])
    ).toBeNull();
    expect(
      contactsRefusal([
        "0x04c000020a0611b1",
        "0x2920010db8000000000000000000000010910211b1cd03",
        `0xbd03${ONION_KEY.slice(0, -6)}97b80311b2`,
      ])
    ).toBeNull();
  });

  it("refuse none at all, a bound the body sets", () => {
    expect(contactsRefusal([])).toEqual({ name: "FIELD_BOUND", index: null });
  });

  it.each([
    // The chain's detail names the item from 1; the index is from 0.
    [
      [onion("0001"), "0x04c000020a060001", onion("0001")],
      2,
      "one contact twice",
    ],
    [
      ["0x04c000020a060001", "0x04c000020a060001", "0x00"],
      1,
      "a repeat before a contact of no form",
    ],
    [
      [onion("0001"), "0x2920010db8000000000000000000000010060000"],
      1,
      "a second contact of no form",
    ],
    [["0x"], 0, "an empty contact"],
    [
      [onion("0001"), onion("0001").toUpperCase().replace("0X", "0x")],
      1,
      "the same bytes in capitals",
    ],
  ])(
    "refuse the first contact that is in no form or given before: %j at %i (%s)",
    (contacts, index) => {
      expect(contactsRefusal(contacts)).toEqual({ name: "FIELD_RULE", index });
    }
  );
});
