import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { RELEASE_LINKS, TOOLKIT_URL } from "@/lib/provenance-deploy/build";
import {
  DEFAULT_EXPLORER_CHAIN_ID,
  DEFAULT_EXPLORER_REGISTRY,
  explorerQuery,
} from "@/lib/provenance-site/explorerParams";
import {
  findKnownRegistry,
  INDEPENDENT_REGISTRIES,
  KNOWN_REGISTRIES,
  type KnownRegistry,
} from "@/lib/provenance-site/knownRegistries";
import { explorerLink, presetFor } from "@/lib/provenance-site/networks";

// Public discovery metadata only. No request, wallet, RPC or gateway participates in the build.
export const dynamic = "force-static";

interface Operator {
  readonly kind: "6529" | "independent";
  readonly name: string;
  readonly url: string;
}

function listing(pin: KnownRegistry, operator: Operator) {
  const { chainId, registry } = pin;
  const network = presetFor(chainId);
  const blockExplorerUrl = explorerLink(chainId, "address", registry);
  if (!network || !blockExplorerUrl) {
    throw new Error("Missing registry network in the provenance directory");
  }
  const query = explorerQuery({ chainId, registry, rpcUrl: network.rpcUrl });
  return {
    name: t(DEFAULT_LOCALE, pin.name),
    network: network.name,
    chainId,
    testnet: network.testnet,
    registry,
    operator,
    explorerUrl: `https://6529.io/provenance/explore${query}`,
    blockExplorerUrl,
  };
}

export function GET() {
  const museum = findKnownRegistry(
    DEFAULT_EXPLORER_CHAIN_ID,
    DEFAULT_EXPLORER_REGISTRY
  );
  if (
    museum?.chainId !== 1 ||
    INDEPENDENT_REGISTRIES.some(({ chainId }) => chainId !== 1)
  ) {
    throw new Error("Missing Ethereum registry in the provenance directory");
  }

  return Response.json(
    {
      schemaVersion: 1,
      contract: "ProvenanceRegistry",
      notice:
        "Each operator maintains its own records. Listing a registry does not imply endorsement by the 6529 Network Museum.",
      registries: [
        listing(museum, {
          kind: "6529",
          name: "6529 Network Museum",
          url: "https://6529.io/museum/network",
        }),
        ...INDEPENDENT_REGISTRIES.map((entry) =>
          listing(entry, {
            kind: "independent",
            name: entry.operatorName,
            url: entry.operatorUrl,
          })
        ),
      ],
      testnets: KNOWN_REGISTRIES.filter(
        (entry) => entry.chainId === 11155111
      ).map((entry) =>
        listing(entry, {
          kind: "6529",
          name: "6529",
          url: "https://6529.io/provenance",
        })
      ),
      verification: {
        specificationUrl: RELEASE_LINKS.specification,
        toolkitUrl: TOOLKIT_URL,
        steps: [
          "Choose your own RPC endpoint and check eth_chainId against chainId. Confirm the registry address with its operator.",
          "At one finalized block, compare the runtime code hash with an independently obtained build and check the registry interface and owner.",
          "Read the record version at that block. Apply its registered canonicalization and hash algorithm to the retrieved content and compare the digest with the on-chain hash.",
        ],
        limits:
          "A matching digest confirms content integrity. It cannot establish the truth of a claim or the identity of an operator.",
      },
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    }
  );
}
