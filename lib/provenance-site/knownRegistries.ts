import { getAddress, type Address } from "viem";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-explorer";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import {
  legacyRegistries,
  registryPins,
} from "@/lib/provenance-core/config/registries";

/**
 * The registries 6529 deployed: the registry the Museum's pages read, then the
 * toolkit's pins and its earlier test registries, in the toolkit's order, each listed once. Each
 * note comes from the contract repository's docs/deployments.md. The
 * explorer reads every other fact, such as the build or whether a registry is frozen, from the
 * chain when the visitor opens it.
 */
export interface KnownRegistry {
  readonly chainId: number;
  readonly registry: Address;
  readonly name: MessageKey;
  readonly note: MessageKey;
}

export interface IndependentRegistry extends KnownRegistry {
  readonly operatorName: string;
  readonly operatorUrl: string;
  readonly operatorLabel: MessageKey;
}

export const INDEPENDENT_REGISTRIES: readonly IndependentRegistry[] = [
  {
    chainId: 1,
    registry: getAddress("0xAB5Db80B65b25eC637B7641Dc4050FB0323F1E62"),
    name: "provenance.explorer.independent.ab5d.name",
    note: "provenance.explorer.independent.ab5d.note",
    operatorName: "AB5D",
    operatorUrl: "https://ab5d.xyz/about/who/",
    operatorLabel: "provenance.explorer.independent.ab5d.operator",
  },
  {
    chainId: 1,
    registry: getAddress("0x924cc72E06A8C7F445E76e10ea2FB59A42012Cf6"),
    name: "provenance.explorer.independent.bd5d.name",
    note: "provenance.explorer.independent.bd5d.note",
    operatorName: "BD5D",
    operatorUrl: "https://bd5d.xyz/about/who/",
    operatorLabel: "provenance.explorer.independent.bd5d.operator",
  },
];

const COPY: Readonly<
  Record<string, { readonly name: MessageKey; readonly note: MessageKey }>
> = {
  "0x03412407fb9b9c38ffba1046712a6d8cd9d52707": {
    name: "provenance.explorer.known.museumMainnet.name",
    note: "provenance.explorer.known.museumMainnet.note",
  },
  "0xd21b24ae64d82685b0752db11fe6af473999a55c": {
    name: "provenance.explorer.known.museumBeta3.name",
    note: "provenance.explorer.known.museumBeta3.note",
  },
  "0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03": {
    name: "provenance.explorer.known.museumBeta1.name",
    note: "provenance.explorer.known.museumBeta1.note",
  },
  "0x0e289576c7565d29018134517309668946ffc912": {
    name: "provenance.explorer.known.vectors.name",
    note: "provenance.explorer.known.vectors.note",
  },
  "0xee91c45a1893fbb45ce8eea170ef05d8d85bb850": {
    name: "provenance.explorer.known.catalogTypes.name",
    note: "provenance.explorer.known.catalogTypes.note",
  },
  "0xff4d580292e85a9532e7653fadfd53f97cda6b5e": {
    name: "provenance.explorer.known.profileV10.name",
    note: "provenance.explorer.known.profileV10.note",
  },
};

const MUSEUM_REGISTRY = {
  chainId: ONCHAIN_MUSEUM_SOURCE.chainId,
  registry: ONCHAIN_MUSEUM_SOURCE.registry,
};

export const KNOWN_REGISTRIES: readonly KnownRegistry[] = [
  MUSEUM_REGISTRY,
  ...registryPins,
  ...legacyRegistries,
].flatMap((pin, index, pins) => {
  const copy = COPY[pin.registry.toLowerCase()];
  const listedBefore = pins
    .slice(0, index)
    .some(
      (earlier) =>
        earlier.chainId === pin.chainId &&
        earlier.registry.toLowerCase() === pin.registry.toLowerCase()
    );
  return copy === undefined || listedBefore
    ? []
    : [
        {
          chainId: pin.chainId,
          registry: getAddress(pin.registry),
          name: copy.name,
          note: copy.note,
        },
      ];
});

export function findKnownRegistry(
  chainId: number,
  registry: Address
): KnownRegistry | undefined {
  return KNOWN_REGISTRIES.find(
    (known) =>
      known.chainId === chainId &&
      known.registry.toLowerCase() === registry.toLowerCase()
  );
}
