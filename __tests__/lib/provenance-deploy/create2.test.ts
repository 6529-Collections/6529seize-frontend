/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { keccak256, type Hex } from "viem";
import creation from "@/lib/provenance-deploy/ProvenanceRegistry.creation.json";
import {
  loadCreationCode,
  REGISTRY_RELEASE,
} from "@/lib/provenance-deploy/build";
import {
  CREATE2_DEPLOYER,
  deploymentData,
  initCode,
  initCodeHash,
  isSalt,
  nameSlug,
  predictAddress,
  saltFromPhrase,
  saltPhrase,
} from "@/lib/provenance-deploy/create2";

// The Sepolia Museum registry, deployments/sepolia-v1.0.0-beta.3.json in the contract repository.
const MUSEUM = {
  owner: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68",
  saltPreimage: "6529networkmuseum.sepolia.v1.0.0-beta.3",
  salt: "0xf81df43f775e5d5dec885c50fe6aa8e30455bcde11eba1e2896f7fddd5785c08",
  initCodeHash:
    "0xc506ec0fa61efb502a191d8069252927435226715dbb6ca890a0a04ee74fb9b6",
  address: "0xD21b24aE64D82685B0752db11Fe6af473999A55C",
} as const;

const code = creation.creationCode as Hex;

describe("the pinned creation code", () => {
  it("hashes to the creation code hash of the copied toolkit's code snapshot", () => {
    expect(keccak256(code)).toBe(REGISTRY_RELEASE.creationCodeHash);
    expect((code.length - 2) / 2).toBe(REGISTRY_RELEASE.creationCodeBytes);
    expect(creation.creationCodeBytes).toBe(REGISTRY_RELEASE.creationCodeBytes);
  });

  it("names the release the snapshot pins", () => {
    expect(creation.tag).toBe(REGISTRY_RELEASE.tag);
    expect(creation.commit).toBe(REGISTRY_RELEASE.commit);
    expect(REGISTRY_RELEASE.tag).toBe("v1.0.0");
    expect(REGISTRY_RELEASE.commit).toBe(
      "0x9874d94d23e221c0d42baa84f4059ee43f90a1fc".slice(2)
    );
  });

  it("is the snapshot whose sha256 the toolkit pins", () => {
    const dir = path.join(process.cwd(), "lib/provenance-core/abi");
    const pin = JSON.parse(readFileSync(path.join(dir, "pin.json"), "utf8"));
    const bytes = readFileSync(path.join(dir, "ProvenanceRegistry.code.json"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(
      pin.sha256["ProvenanceRegistry.code.json"]
    );
  });

  it("loads through the dynamic import the wizard uses", async () => {
    await expect(loadCreationCode()).resolves.toBe(code);
  });
});

describe("CREATE2 address", () => {
  it("reproduces the Sepolia Museum registry's salt, init code hash and address", () => {
    // Its salt names the release it was deployed from, v1.0.0-beta.3, whose code the pinned
    // v1.0.0 release repeats byte for byte.
    expect(
      saltPhrase("6529networkmuseum", "sepolia", "v1.0.0-beta.3")
    ).toBe(MUSEUM.saltPreimage);
    expect(saltFromPhrase(MUSEUM.saltPreimage)).toBe(MUSEUM.salt);
    expect(initCodeHash(code, MUSEUM.owner)).toBe(MUSEUM.initCodeHash);
    expect(predictAddress(MUSEUM.salt, MUSEUM.initCodeHash)).toBe(
      MUSEUM.address
    );
  });

  it("builds the factory call as the salt followed by the init code", () => {
    const data = deploymentData(MUSEUM.salt, code, MUSEUM.owner);
    expect(data.slice(0, 66)).toBe(MUSEUM.salt);
    expect(`0x${data.slice(66)}`).toBe(initCode(code, MUSEUM.owner));
    expect(data.endsWith(MUSEUM.owner.slice(2).toLowerCase())).toBe(true);
    expect((data.length - 2) / 2).toBe(
      32 + REGISTRY_RELEASE.creationCodeBytes + 32
    );
  });

  it("uses the deterministic deployment proxy", () => {
    expect(CREATE2_DEPLOYER).toBe("0x4e59b44847b379578588920cA78FbF26c0B4956C");
  });
});

describe("salt inputs", () => {
  it("turns a name into a slug", () => {
    expect(nameSlug("6529 Network Museum")).toBe("6529-network-museum");
    expect(nameSlug("  Crème Brûlée Collection!  ")).toBe(
      "creme-brulee-collection"
    );
    expect(nameSlug("---")).toBe("");
    expect(nameSlug("a".repeat(80))).toHaveLength(64);
  });

  it("gives each network its own salt", () => {
    expect(saltFromPhrase(saltPhrase("My Archive", "sepolia", "v1"))).not.toBe(
      saltFromPhrase(saltPhrase("My Archive", "base", "v1"))
    );
  });

  it("accepts only 32-byte hex salts", () => {
    expect(isSalt(MUSEUM.salt)).toBe(true);
    expect(isSalt(MUSEUM.salt.slice(0, 64))).toBe(false);
    expect(isSalt(`${MUSEUM.salt}00`)).toBe(false);
    expect(isSalt("0xzz")).toBe(false);
  });
});
