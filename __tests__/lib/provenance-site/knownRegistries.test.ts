/**
 * @jest-environment node
 */
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import {
  legacyRegistries,
  registryPins,
} from "@/lib/provenance-core/config/registries";
import {
  findKnownRegistry,
  KNOWN_REGISTRIES,
} from "@/lib/provenance-site/knownRegistries";

describe("known registries", () => {
  it("lists the Museum's registry, then every registry the toolkit pins or keeps, each once", () => {
    const toolkit = [...registryPins, ...legacyRegistries]
      .map((pin) => pin.registry.toLowerCase())
      .filter(
        (registry) => registry !== ONCHAIN_MUSEUM_SOURCE.registry.toLowerCase()
      );
    expect(
      KNOWN_REGISTRIES.map((known) => known.registry.toLowerCase())
    ).toEqual([ONCHAIN_MUSEUM_SOURCE.registry.toLowerCase(), ...toolkit]);
  });

  it("starts with the Museum's mainnet registry, then its Sepolia test registries", () => {
    expect(KNOWN_REGISTRIES[0]).toMatchObject({
      chainId: 1,
      registry: "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707",
    });
    expect(EN_US_MESSAGES[KNOWN_REGISTRIES[0]!.note]).toContain(
      "The Museum's pages on 6529.io read this registry."
    );
    expect(KNOWN_REGISTRIES[1]).toMatchObject({
      chainId: 11155111,
      registry: "0xD21b24aE64D82685B0752db11Fe6af473999A55C",
    });
    expect(EN_US_MESSAGES[KNOWN_REGISTRIES[1]!.note]).toContain(
      "The Museum's pages read its registry on Ethereum mainnet instead."
    );
    expect(KNOWN_REGISTRIES[2]).toMatchObject({
      chainId: 11155111,
      registry: "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03",
    });
    expect(EN_US_MESSAGES[KNOWN_REGISTRIES[2]!.note]).toContain(
      "Frozen since 4 December 2026"
    );
  });

  it("names every Sepolia registry as a test registry", () => {
    const sepolia = KNOWN_REGISTRIES.filter(
      (known) => known.chainId === 11155111
    );
    expect(sepolia).toHaveLength(5);
    for (const known of sepolia)
      expect(EN_US_MESSAGES[known.name]).toMatch(/\btest\b/iu);
    expect(EN_US_MESSAGES[KNOWN_REGISTRIES[0]!.name]).not.toMatch(/\btest\b/iu);
  });

  it("gives every registry a name and a note in the message catalog", () => {
    for (const known of KNOWN_REGISTRIES) {
      expect(EN_US_MESSAGES[known.name]).toEqual(expect.any(String));
      expect(EN_US_MESSAGES[known.note]).toEqual(expect.any(String));
    }
  });

  it("finds a registry by chain and address in any letter case", () => {
    expect(
      findKnownRegistry(1, "0x03412407fb9b9c38ffba1046712a6d8cd9d52707")
    ).toBe(KNOWN_REGISTRIES[0]);
    expect(
      findKnownRegistry(11155111, "0xd21b24ae64d82685b0752db11fe6af473999a55c")
    ).toBe(KNOWN_REGISTRIES[1]);
    expect(
      findKnownRegistry(1, "0xD21b24aE64D82685B0752db11Fe6af473999A55C")
    ).toBeUndefined();
  });
});
