/**
 * @jest-environment node
 */
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import {
  legacyRegistries,
  registryPins,
} from "@/lib/provenance-core/config/registries";
import {
  findKnownRegistry,
  KNOWN_REGISTRIES,
} from "@/lib/provenance-site/knownRegistries";

describe("known registries", () => {
  it("lists every registry the toolkit pins or keeps, in the toolkit's order", () => {
    expect(
      KNOWN_REGISTRIES.map((known) => known.registry.toLowerCase())
    ).toEqual(
      [...registryPins, ...legacyRegistries].map((pin) =>
        pin.registry.toLowerCase()
      )
    );
  });

  it("starts with the Museum's current registry, then the frozen beta.1 registry", () => {
    expect(KNOWN_REGISTRIES[0]).toMatchObject({
      chainId: 11155111,
      registry: "0xD21b24aE64D82685B0752db11Fe6af473999A55C",
    });
    expect(KNOWN_REGISTRIES[1]).toMatchObject({
      chainId: 11155111,
      registry: "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03",
    });
    expect(EN_US_MESSAGES[KNOWN_REGISTRIES[1]!.note]).toContain(
      "Frozen since 4 December 2026"
    );
  });

  it("gives every registry a name and a note in the message catalog", () => {
    for (const known of KNOWN_REGISTRIES) {
      expect(EN_US_MESSAGES[known.name]).toEqual(expect.any(String));
      expect(EN_US_MESSAGES[known.note]).toEqual(expect.any(String));
    }
  });

  it("finds a registry by chain and address in any letter case", () => {
    expect(
      findKnownRegistry(11155111, "0xd21b24ae64d82685b0752db11fe6af473999a55c")
    ).toBe(KNOWN_REGISTRIES[0]);
    expect(
      findKnownRegistry(1, "0xD21b24aE64D82685B0752db11Fe6af473999A55C")
    ).toBeUndefined();
  });
});
