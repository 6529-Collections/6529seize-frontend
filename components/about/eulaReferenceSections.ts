import "@/i18n/namespaces/legal-eula";
import "@/i18n/namespaces/legal-terms";
import type { MessageKey } from "@/i18n/messages";

function message(id: MessageKey, values: Record<string, string> = {}) {
  return { id, values };
}

export type ReferenceLine = string | ReturnType<typeof message>;

interface ReferenceSection {
  readonly heading: ReferenceLine;
  readonly paragraphs: readonly (readonly [
    ReferenceLine,
    ...ReferenceLine[],
  ])[];
  readonly includesMinting?: boolean;
}

function paragraphSection(
  heading: MessageKey,
  ...paragraphs: readonly [MessageKey, ...MessageKey[]]
): ReferenceSection {
  return {
    heading: message(heading),
    paragraphs: paragraphs.map((key) => [message(key)]),
  };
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
  paragraphSection(
    "legal.terms.platformChanges.heading",
    "legal.terms.platformChanges.clause1"
  ),
  paragraphSection(
    "legal.terms.mission.heading",
    "legal.terms.mission.clause1",
    "legal.terms.mission.clause2"
  ),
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
  paragraphSection(
    "legal.terms.externalPlatforms.heading",
    "legal.terms.externalPlatforms.clause1",
    "legal.terms.externalPlatforms.clause2",
    "legal.terms.externalPlatforms.clause3",
    "legal.terms.externalPlatforms.clause4"
  ),
  {
    heading: message("legal.terms.risks.heading"),
    paragraphs: [
      [message("legal.eula.risk.p1")],
      [message("legal.eula.risk.p2", { mobileApp: "6529Mobile" })],
      [message("legal.terms.risks.clause2")],
    ],
  },
  paragraphSection(
    "legal.terms.futureValue.heading",
    "legal.terms.futureValue.clause1",
    "legal.terms.futureValue.clause2"
  ),
  paragraphSection(
    "legal.terms.royalties.heading",
    "legal.terms.royalties.clause1",
    "legal.terms.royalties.clause2"
  ),
  {
    heading: "CC0",
    paragraphs: [
      [message("legal.terms.cc0.clause1")],
      [message("legal.terms.cc0.clause2")],
      [message("legal.terms.cc0.clause3")],
    ],
  },
  paragraphSection(
    "legal.terms.utility.heading",
    "legal.terms.utility.clause1",
    "legal.terms.utility.clause2",
    "legal.terms.utility.clause3"
  ),
  paragraphSection(
    "legal.terms.thirdParties.heading",
    "legal.terms.thirdParties.clause1",
    "legal.terms.thirdParties.clause2"
  ),
  paragraphSection(
    "legal.terms.delegation.heading",
    "legal.eula.delegation.p1",
    "legal.terms.delegation.clause2"
  ),
  paragraphSection(
    "legal.terms.sanctions.heading",
    "legal.eula.sanctions.p1",
    "legal.terms.sanctions.clause2",
    "legal.terms.sanctions.clause5"
  ),
  paragraphSection(
    "legal.terms.ethResponsibility.heading",
    "legal.terms.ethResponsibility.clause1",
    "legal.terms.ethResponsibility.clause2",
    "legal.terms.ethResponsibility.clause3"
  ),
  paragraphSection(
    "legal.terms.phishing.heading",
    "legal.terms.phishing.clause1",
    "legal.terms.phishing.clause2",
    "legal.terms.phishing.clause3"
  ),
  paragraphSection(
    "legal.terms.ethereum.heading",
    "legal.terms.ethereum.clause1",
    "legal.terms.ethereum.clause2"
  ),
  paragraphSection(
    "legal.terms.security.heading",
    "legal.terms.security.clause1",
    "legal.terms.security.clause2",
    "legal.terms.security.clause3"
  ),
  paragraphSection(
    "legal.terms.feedback.heading",
    "legal.terms.feedback.clause1",
    "legal.terms.feedback.clause2",
    "legal.terms.feedback.clause3"
  ),
  paragraphSection(
    "legal.terms.externalContent.heading",
    "legal.terms.externalContent.clause1",
    "legal.terms.externalContent.clause2"
  ),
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
  paragraphSection(
    "legal.terms.damages.heading",
    "legal.terms.damages.clause1"
  ),
  paragraphSection(
    "legal.terms.liability.heading",
    "legal.terms.liability.clause1",
    "legal.terms.liability.clause2"
  ),
  paragraphSection(
    "legal.terms.release.heading",
    "legal.terms.release.clause1",
    "legal.terms.release.clause2"
  ),
  paragraphSection(
    "legal.terms.governingLaw.heading",
    "legal.terms.governingLaw.clause1"
  ),
  paragraphSection(
    "legal.terms.enforcement.heading",
    "legal.terms.enforcement.clause1"
  ),
  paragraphSection(
    "legal.terms.headings.heading",
    "legal.terms.headings.clause1"
  ),
  paragraphSection(
    "legal.terms.electronicCommunication.heading",
    "legal.terms.electronicCommunication.clause1"
  ),
  paragraphSection(
    "legal.terms.severability.heading",
    "legal.terms.severability.clause1"
  ),
  paragraphSection("legal.terms.transfer.heading", "legal.eula.transfer.p1"),
];
