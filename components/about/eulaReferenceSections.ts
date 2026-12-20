import "@/i18n/namespaces/legal-eula";
import "@/i18n/namespaces/legal-terms";
import type { MessageKey } from "@/i18n/messages";

function message(id: MessageKey, values: Record<string, string> = {}) {
  return { id, values };
}

export type ReferenceLine = string | ReturnType<typeof message>;

export interface ReferenceSection {
  readonly heading: ReferenceLine;
  readonly paragraphs: readonly (readonly [
    ReferenceLine,
    ...ReferenceLine[],
  ])[];
  readonly includesMinting?: boolean;
}

export const referenceSections: readonly ReferenceSection[] = [
  {
    heading: message("legal.terms.definitions.label1"),
    paragraphs: [
      [message("legal.terms.definitions.clause2")],
      [
        message("legal.eula.definitions.p2", {
          agreementName: "EULA",
          agreementAbbreviation: "EULA",
        }),
        message("legal.terms.definitions.clause4"),
        message("legal.terms.definitions.clause5"),
        message("legal.terms.definitions.clause6"),
        message("legal.terms.definitions.clause7"),
        message("legal.eula.definitions.p7", { mobileApp: "6529Mobile" }),
        message("legal.eula.definitions.p8", {
          website: "6529.io",
          subdomains: "6529.io",
          ipfs: "IPFS",
          arweave: "Arweave",
        }),
        message("legal.terms.definitions.clause9"),
      ],
    ],
  },
  {
    heading: message("legal.terms.principles.heading"),
    paragraphs: [
      [message("legal.terms.principles.clause1")],
      [message("legal.terms.principles.clause2")],
      [
        message("legal.terms.principles.clause3"),
        message("legal.eula.principles.p4"),
        message("legal.terms.principles.clause5"),
        message("legal.eula.principles.p6"),
      ],
      [message("legal.eula.principles.p7")],
      [message("legal.terms.principles.clause8")],
      [
        message("legal.eula.principles.p9", {
          collection: "6529",
          license: "CC0",
          network: "6529",
        }),
      ],
    ],
  },
  {
    heading: message("legal.terms.participation.heading"),
    paragraphs: [
      [
        message("legal.eula.houseRules1.p1", {
          mobileApp: "6529Mobile",
          appReference: "6529Mobile",
        }),
      ],
    ],
  },
  {
    heading: message("legal.terms.termination.heading"),
    paragraphs: [
      [message("legal.terms.termination.clause1")],
      [message("legal.eula.houseRules2.p2", { network: "6529" })],
      [
        message("legal.eula.houseRules2.p3", {
          hours: "24",
          supportEmail: "support@6529.io",
        }),
      ],
    ],
  },
  {
    heading: message("legal.terms.communications.heading"),
    paragraphs: [
      [message("legal.terms.communications.clause1", { link1: "punk6529" })],
      [message("legal.terms.communications.clause2")],
      [message("legal.terms.communications.clause3")],
    ],
  },
  {
    heading: message("legal.terms.amendments.heading"),
    paragraphs: [
      [message("legal.terms.amendments.clause1")],
      [message("legal.eula.changes1.p2", { agreement: "EULA" })],
      [message("legal.terms.amendments.clause3")],
    ],
  },
  {
    heading: message("legal.terms.platformChanges.heading"),
    paragraphs: [[message("legal.terms.platformChanges.clause1")]],
  },
  {
    heading: message("legal.terms.mission.heading"),
    paragraphs: [
      [message("legal.terms.mission.clause1")],
      [message("legal.terms.mission.clause2")],
    ],
  },
  {
    heading: message("legal.terms.participationGuidance.heading"),
    paragraphs: [
      [message("legal.terms.participationGuidance.clause1")],
      [
        "6529.io/about/the-memes",
        "6529.io/about/6529-gradient",
        "6529.io/about/meme-lab",
        "6529.io/about/faq",
      ],
    ],
  },
  {
    heading: message("legal.terms.intellectualProperty.heading"),
    paragraphs: [
      [message("legal.terms.intellectualProperty.clause1")],
      [message("legal.terms.intellectualProperty.clause2")],
      ["6529.io/about/license"],
    ],
  },
  {
    heading: message("legal.terms.minting.heading"),
    paragraphs: [
      [message("legal.terms.minting.clause1")],
      [message("eula.modal.mintingReference")],
    ],
    includesMinting: true,
  },
  {
    heading: message("legal.eula.privacy.heading"),
    paragraphs: [
      [message("legal.eula.privacy.p1")],
      ["6529.io/about/privacy-policy", "https://6529.io/about/cookie-policy"],
    ],
  },
  {
    heading: message("about.contents.pages.copyright"),
    paragraphs: [
      [message("legal.terms.copyright.clause1"), "6529.io/about/copyright"],
    ],
  },
  {
    heading: message("legal.terms.externalPlatforms.heading"),
    paragraphs: [
      [message("legal.terms.externalPlatforms.clause1")],
      [message("legal.terms.externalPlatforms.clause2")],
      [message("legal.terms.externalPlatforms.clause3")],
      [message("legal.terms.externalPlatforms.clause4")],
    ],
  },
  {
    heading: message("legal.terms.risks.heading"),
    paragraphs: [
      [message("legal.eula.risk.p1")],
      [message("legal.eula.risk.p2", { mobileApp: "6529Mobile" })],
      [message("legal.terms.risks.clause2")],
    ],
  },
  {
    heading: message("legal.terms.futureValue.heading"),
    paragraphs: [
      [message("legal.terms.futureValue.clause1")],
      [message("legal.terms.futureValue.clause2")],
    ],
  },
  {
    heading: message("legal.terms.royalties.heading"),
    paragraphs: [
      [message("legal.terms.royalties.clause1")],
      [message("legal.terms.royalties.clause2")],
    ],
  },
  {
    heading: "CC0",
    paragraphs: [
      [message("legal.terms.cc0.clause1")],
      [message("legal.terms.cc0.clause2")],
      [message("legal.terms.cc0.clause3")],
    ],
  },
  {
    heading: message("legal.terms.utility.heading"),
    paragraphs: [
      [message("legal.terms.utility.clause1")],
      [message("legal.terms.utility.clause2")],
      [message("legal.terms.utility.clause3")],
    ],
  },
  {
    heading: message("legal.terms.thirdParties.heading"),
    paragraphs: [
      [message("legal.terms.thirdParties.clause1")],
      [message("legal.terms.thirdParties.clause2")],
    ],
  },
  {
    heading: message("legal.terms.delegation.heading"),
    paragraphs: [
      [message("legal.eula.delegation.p1")],
      [message("legal.terms.delegation.clause2")],
    ],
  },
  {
    heading: message("legal.terms.sanctions.heading"),
    paragraphs: [
      [message("legal.eula.sanctions.p1")],
      [message("legal.terms.sanctions.clause2")],
      [message("legal.terms.sanctions.clause5")],
    ],
  },
  {
    heading: message("legal.terms.ethResponsibility.heading"),
    paragraphs: [
      [message("legal.terms.ethResponsibility.clause1")],
      [message("legal.terms.ethResponsibility.clause2")],
      [message("legal.terms.ethResponsibility.clause3")],
    ],
  },
  {
    heading: message("legal.terms.phishing.heading"),
    paragraphs: [
      [message("legal.terms.phishing.clause1")],
      [message("legal.terms.phishing.clause2")],
      [message("legal.terms.phishing.clause3")],
    ],
  },
  {
    heading: message("legal.terms.ethereum.heading"),
    paragraphs: [
      [message("legal.terms.ethereum.clause1")],
      [message("legal.terms.ethereum.clause2")],
    ],
  },
  {
    heading: message("legal.terms.security.heading"),
    paragraphs: [
      [message("legal.terms.security.clause1")],
      [message("legal.terms.security.clause2")],
      [message("legal.terms.security.clause3")],
    ],
  },
  {
    heading: message("legal.terms.feedback.heading"),
    paragraphs: [
      [message("legal.terms.feedback.clause1")],
      [message("legal.terms.feedback.clause2")],
      [message("legal.terms.feedback.clause3")],
    ],
  },
  {
    heading: message("legal.terms.externalContent.heading"),
    paragraphs: [
      [message("legal.terms.externalContent.clause1")],
      [message("legal.terms.externalContent.clause2")],
    ],
  },
  {
    heading: message("legal.terms.arbitration.heading"),
    paragraphs: [
      [message("legal.terms.arbitration.clause1")],
      [message("legal.terms.arbitration.clause2")],
      [message("legal.terms.arbitration.clause3")],
      [message("legal.terms.arbitration.clause4")],
      [message("legal.terms.arbitration.clause5")],
      ["6529.io/dispute-resolution"],
    ],
  },
  {
    heading: message("legal.terms.indemnity.heading"),
    paragraphs: [
      [message("legal.terms.indemnity.clause1")],
      [
        message("legal.terms.indemnity.clause2"),
        message("legal.terms.indemnity.clause3"),
        message("legal.terms.indemnity.clause4"),
        message("legal.terms.indemnity.clause5"),
        message("legal.terms.indemnity.clause6"),
        message("legal.terms.indemnity.clause7"),
        message("legal.terms.indemnity.clause8"),
        message("legal.terms.indemnity.clause9"),
      ],
      [message("legal.terms.indemnity.clause11")],
    ],
  },
  {
    heading: message("legal.terms.disclaimers.heading"),
    paragraphs: [
      [message("legal.terms.disclaimers.clause1")],
      [
        message("legal.eula.disclaimers.p2", {
          sectionTen: "#10",
          sectionEleven: "#11",
          sectionThirteen: "#13",
          sectionTwentyEight: "#28",
          sectionThirty: "#30",
        }),
      ],
    ],
  },
  {
    heading: message("legal.terms.damages.heading"),
    paragraphs: [[message("legal.terms.damages.clause1")]],
  },
  {
    heading: message("legal.terms.liability.heading"),
    paragraphs: [
      [message("legal.terms.liability.clause1")],
      [message("legal.terms.liability.clause2")],
    ],
  },
  {
    heading: message("legal.terms.release.heading"),
    paragraphs: [
      [message("legal.terms.release.clause1")],
      [message("legal.terms.release.clause2")],
    ],
  },
  {
    heading: message("legal.terms.governingLaw.heading"),
    paragraphs: [[message("legal.terms.governingLaw.clause1")]],
  },
  {
    heading: message("legal.terms.enforcement.heading"),
    paragraphs: [[message("legal.terms.enforcement.clause1")]],
  },
  {
    heading: message("legal.terms.headings.heading"),
    paragraphs: [[message("legal.terms.headings.clause1")]],
  },
  {
    heading: message("legal.terms.electronicCommunication.heading"),
    paragraphs: [[message("legal.terms.electronicCommunication.clause1")]],
  },
  {
    heading: message("legal.terms.severability.heading"),
    paragraphs: [[message("legal.terms.severability.clause1")]],
  },
  {
    heading: message("legal.terms.transfer.heading"),
    paragraphs: [[message("legal.eula.transfer.p1")]],
  },
];
