import {
  ethereumAddressUrl,
  ipfsGatewayUrl,
  registryAddressUrl,
  registryBlockUrl,
} from "@/components/museum/catalogue/explorer";
import type { MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import { MUSEUM_WAVE_URL } from "../about/AboutPractical";

/*
 * The Questions page, in its order: each section's questions, and each
 * answer's paragraphs and lists as message keys. A paragraph's placeholders
 * are links, each with its own label. The addresses at the end are the
 * registry's state at release 1, the facts the answers give.
 */

/** A link inside a paragraph: its words, and where it goes. */
export interface FaqLink {
  readonly label: MessageKey;
  readonly href: string;
}

export type FaqBlock =
  | {
      readonly kind: "text";
      readonly text: MessageKey;
      readonly links?: Readonly<Record<string, FaqLink>>;
    }
  | { readonly kind: "list"; readonly items: readonly MessageKey[] }
  | {
      readonly kind: "terms";
      readonly items: readonly {
        readonly term: MessageKey;
        readonly body: MessageKey;
      }[];
    };

export interface FaqQuestion {
  /** The question's anchor, so an answer can be linked on its own. */
  readonly id: string;
  readonly question: MessageKey;
  readonly blocks: readonly FaqBlock[];
}

export interface FaqSection {
  readonly id: string;
  readonly heading: MessageKey;
  readonly questions: readonly FaqQuestion[];
}

/** One line of the address list: its words, the value and its explorer link. */
export interface FaqAddress {
  readonly key: string;
  readonly label: MessageKey;
  readonly value: string;
  readonly href: string;
  /** An address or a CID, set in monospace; a block number is not. */
  readonly code: boolean;
}

const PROVENANCE = "/provenance";
const PROVENANCE_DEPLOY = "/provenance/deploy";
/** The Guides heading of the Essays page, where the rights guides are listed. */
const RIGHTS_GUIDES = `${museumRoutes.essays}#essays-guides`;

const text = (
  key: MessageKey,
  links?: Readonly<Record<string, FaqLink>>
): FaqBlock =>
  links === undefined
    ? { kind: "text", text: key }
    : { kind: "text", text: key, links };

const THE_MUSEUM: FaqSection = {
  id: "the-museum",
  heading: "museum.catalogue.faq.museum.heading",
  questions: [
    {
      id: "what-is-the-museum",
      question: "museum.catalogue.faq.museum.what.question",
      blocks: [
        text("museum.catalogue.faq.museum.what.p1"),
        text("museum.catalogue.faq.museum.what.p2"),
        text("museum.catalogue.faq.museum.what.p3", {
          site: {
            label: "museum.catalogue.faq.museum.what.site",
            href: museumRoutes.home,
          },
        }),
      ],
    },
    {
      id: "what-is-6529-provenance",
      question: "museum.catalogue.faq.museum.provenance.question",
      blocks: [
        text("museum.catalogue.faq.museum.provenance.p1", {
          provenance: {
            label: "museum.catalogue.faq.provenanceLink",
            href: PROVENANCE,
          },
        }),
        text("museum.catalogue.faq.museum.provenance.p2"),
        text("museum.catalogue.faq.museum.provenance.p3"),
      ],
    },
    {
      id: "how-works-come-in",
      question: "museum.catalogue.faq.museum.arrive.question",
      blocks: [
        text("museum.catalogue.faq.museum.arrive.p1", {
          ways: {
            label: "museum.catalogue.faq.museum.arrive.ways",
            href: museumRoutes.about,
          },
        }),
        {
          kind: "terms",
          items: [
            {
              term: "museum.catalogue.faq.museum.arrive.gift.term",
              body: "museum.catalogue.faq.museum.arrive.gift.body",
            },
            {
              term: "museum.catalogue.faq.museum.arrive.communityPurchase.term",
              body: "museum.catalogue.faq.museum.arrive.communityPurchase.body",
            },
            {
              term: "museum.catalogue.faq.museum.arrive.memeCardPurchase.term",
              body: "museum.catalogue.faq.museum.arrive.memeCardPurchase.body",
            },
            {
              term: "museum.catalogue.faq.museum.arrive.openCall.term",
              body: "museum.catalogue.faq.museum.arrive.openCall.body",
            },
          ],
        },
        text("museum.catalogue.faq.museum.arrive.p2"),
      ],
    },
    {
      id: "does-the-museum-own-the-works",
      question: "museum.catalogue.faq.museum.own.question",
      blocks: [
        text("museum.catalogue.faq.museum.own.p1"),
        text("museum.catalogue.faq.museum.own.p2"),
        text("museum.catalogue.faq.museum.own.p3"),
      ],
    },
    {
      id: "can-i-use-the-images",
      question: "museum.catalogue.faq.museum.images.question",
      blocks: [
        text("museum.catalogue.faq.museum.images.p1", {
          guides: {
            label: "museum.catalogue.faq.museum.images.guides",
            href: RIGHTS_GUIDES,
          },
        }),
      ],
    },
    {
      id: "do-i-need-a-wallet",
      question: "museum.catalogue.faq.museum.wallet.question",
      blocks: [text("museum.catalogue.faq.museum.wallet.p1")],
    },
  ],
};

const THE_RECORD: FaqSection = {
  id: "the-record",
  heading: "museum.catalogue.faq.record.heading",
  questions: [
    {
      id: "ethereum-and-ipfs",
      question: "museum.catalogue.faq.record.where.question",
      blocks: [
        text("museum.catalogue.faq.record.where.p1"),
        {
          kind: "list",
          items: [
            "museum.catalogue.faq.record.where.hash",
            "museum.catalogue.faq.record.where.cid",
            "museum.catalogue.faq.record.where.published",
            "museum.catalogue.faq.record.where.history",
          ],
        },
        text("museum.catalogue.faq.record.where.p2"),
        text("museum.catalogue.faq.record.where.p3"),
      ],
    },
    {
      id: "releases-and-sealing",
      question: "museum.catalogue.faq.record.release.question",
      blocks: [
        text("museum.catalogue.faq.record.release.p1"),
        text("museum.catalogue.faq.record.release.p2"),
        text("museum.catalogue.faq.record.release.p3"),
      ],
    },
    {
      id: "who-can-change-a-record",
      question: "museum.catalogue.faq.record.change.question",
      blocks: [
        text("museum.catalogue.faq.record.change.p1"),
        text("museum.catalogue.faq.record.change.p2"),
        text("museum.catalogue.faq.record.change.p3"),
        text("museum.catalogue.faq.record.change.p4"),
      ],
    },
    {
      id: "corrections",
      question: "museum.catalogue.faq.record.correct.question",
      blocks: [
        // Plain words: the Museum's site carries no GitHub links.
        text("museum.catalogue.faq.record.correct.p1", {
          wave: {
            label: "museum.catalogue.faq.record.correct.wave",
            href: MUSEUM_WAVE_URL,
          },
        }),
      ],
    },
  ],
};

const CHECKING: FaqSection = {
  id: "checking-a-record",
  heading: "museum.catalogue.faq.checking.heading",
  questions: [
    {
      id: "check-a-record-yourself",
      question: "museum.catalogue.faq.checking.check.question",
      blocks: [
        text("museum.catalogue.faq.checking.check.p1", {
          toolkit: {
            label: "museum.catalogue.faq.checking.check.toolkit",
            href: PROVENANCE,
          },
        }),
        text("museum.catalogue.faq.checking.check.p2", {
          home: {
            label: "museum.catalogue.faq.checking.check.home",
            href: museumRoutes.home,
          },
        }),
      ],
    },
    {
      id: "what-a-match-proves",
      question: "museum.catalogue.faq.checking.match.question",
      blocks: [text("museum.catalogue.faq.checking.match.p1")],
    },
  ],
};

const STORAGE: FaqSection = {
  id: "storage",
  heading: "museum.catalogue.faq.storage.heading",
  questions: [
    {
      id: "if-6529-goes-offline",
      question: "museum.catalogue.faq.storage.offline.question",
      blocks: [
        text("museum.catalogue.faq.storage.offline.p1"),
        text("museum.catalogue.faq.storage.offline.p2"),
      ],
    },
    {
      id: "where-the-files-are-kept",
      question: "museum.catalogue.faq.storage.files.question",
      blocks: [
        text("museum.catalogue.faq.storage.files.p1"),
        text("museum.catalogue.faq.storage.files.p2"),
      ],
    },
  ],
};

const THE_CONTRACT: FaqSection = {
  id: "the-contract",
  heading: "museum.catalogue.faq.contract.heading",
  questions: [
    {
      id: "audit",
      question: "museum.catalogue.faq.contract.audit.question",
      blocks: [
        text("museum.catalogue.faq.contract.audit.p1"),
        {
          kind: "list",
          items: [
            "museum.catalogue.faq.contract.audit.value",
            "museum.catalogue.faq.contract.audit.owner",
            "museum.catalogue.faq.contract.audit.successor",
          ],
        },
        text("museum.catalogue.faq.contract.audit.p2", {
          provenance: {
            label: "museum.catalogue.faq.provenanceLink",
            href: PROVENANCE,
          },
        }),
      ],
    },
  ],
};

const USING: FaqSection = {
  id: "using-6529-provenance",
  heading: "museum.catalogue.faq.using.heading",
  questions: [
    {
      id: "cost",
      question: "museum.catalogue.faq.using.cost.question",
      blocks: [
        text("museum.catalogue.faq.using.cost.p1"),
        text("museum.catalogue.faq.using.cost.p2"),
      ],
    },
    {
      id: "use-it-yourself",
      question: "museum.catalogue.faq.using.others.question",
      blocks: [
        text("museum.catalogue.faq.using.others.p1"),
        text("museum.catalogue.faq.using.others.p2", {
          guide: {
            label: "museum.catalogue.faq.using.others.guide",
            href: PROVENANCE_DEPLOY,
          },
        }),
      ],
    },
    {
      id: "standards",
      question: "museum.catalogue.faq.using.standards.question",
      blocks: [
        text("museum.catalogue.faq.using.standards.p1", {
          profile: {
            label: "museum.catalogue.faq.using.standards.profile",
            href: museumRoutes.aboutStandards,
          },
        }),
        text("museum.catalogue.faq.using.standards.p2"),
        {
          kind: "list",
          items: [
            "museum.catalogue.faq.using.standards.artists",
            "museum.catalogue.faq.using.standards.works",
            "museum.catalogue.faq.using.standards.materials",
            "museum.catalogue.faq.using.standards.dates",
          ],
        },
        text("museum.catalogue.faq.using.standards.p3"),
        {
          kind: "list",
          items: [
            "museum.catalogue.faq.using.standards.linkedArt",
            "museum.catalogue.faq.using.standards.premis",
            "museum.catalogue.faq.using.standards.iiif",
          ],
        },
      ],
    },
    {
      id: "read-the-records",
      question: "museum.catalogue.faq.using.read.question",
      blocks: [text("museum.catalogue.faq.using.read.p1")],
    },
  ],
};

export const FAQ_SECTIONS: readonly FaqSection[] = [
  THE_MUSEUM,
  THE_RECORD,
  CHECKING,
  STORAGE,
  THE_CONTRACT,
  USING,
];

/** The account 6529 authorized to publish to the Museum's registry. */
const PUBLISHER_KEY = "0xf818498eC7067363E44831d3BC3a8560778D4bb1";
/** The Museum's Safe, which holds the works; not the registry's owner. */
const MUSEUM_SAFE = "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c";
const DEPLOY_BLOCK = 26_609_074;
const RELEASE_1_SEAL_BLOCK = 26_610_016;
const RELEASE_1_MANIFEST =
  "bafybeia24vcgvvgzfofl7qobout52tq36vd5hbhnvfrfs37raniajbizhy";
const RELEASE_1_FILE_INDEX =
  "bafybeidvdyo6hx6ddviruvncyygdq26lpxrpbfaobbogvwv4ccstwpeiha";

const account = (
  key: string,
  label: MessageKey,
  address: string
): FaqAddress => ({
  key,
  label,
  value: address,
  href: registryAddressUrl(address),
  code: true,
});

const cid = (key: string, label: MessageKey, value: string): FaqAddress => ({
  key,
  label,
  value,
  href: ipfsGatewayUrl(value),
  code: true,
});

/**
 * The address list, with each block number as a plain number the page
 * formats. Accounts and blocks link to the registry's explorer, CIDs to
 * 6529's IPFS gateway.
 */
export function faqAddresses(
  formatBlock: (block: number) => string
): readonly FaqAddress[] {
  const block = (
    key: string,
    label: MessageKey,
    number: number
  ): FaqAddress => ({
    key,
    label,
    value: formatBlock(number),
    href: registryBlockUrl(number),
    code: false,
  });
  return [
    account(
      "registry",
      "museum.catalogue.faq.addresses.registry",
      ONCHAIN_MUSEUM_SOURCE.registry
    ),
    account(
      "owner",
      "museum.catalogue.faq.addresses.owner",
      ONCHAIN_MUSEUM_SOURCE.owner
    ),
    account(
      "publisher",
      "museum.catalogue.faq.addresses.publisher",
      PUBLISHER_KEY
    ),
    {
      key: "safe",
      label: "museum.catalogue.faq.addresses.safe",
      value: MUSEUM_SAFE,
      // The works are tokens on Ethereum mainnet, wherever the registry runs.
      href: ethereumAddressUrl(MUSEUM_SAFE),
      code: true,
    },
    block("deployed", "museum.catalogue.faq.addresses.deployed", DEPLOY_BLOCK),
    block(
      "release",
      "museum.catalogue.faq.addresses.release",
      RELEASE_1_SEAL_BLOCK
    ),
    cid(
      "manifest",
      "museum.catalogue.faq.addresses.manifest",
      RELEASE_1_MANIFEST
    ),
    cid(
      "file-index",
      "museum.catalogue.faq.addresses.fileIndex",
      RELEASE_1_FILE_INDEX
    ),
  ];
}
