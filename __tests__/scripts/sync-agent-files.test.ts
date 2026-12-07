const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  GLOSSARY_TAG,
  MIN_GLOSSARY_TERMS,
  REQUIRED_LLMS_PATHS,
  repoRoot,
  buildGlossaryArtifact,
  isGlossaryRecord,
  renderLlmsTemplate,
  syncAgentFiles,
} = require("../../scripts/sync-agent-files.cjs");
const {
  AGENT_DISCOVERY_ROBOTS_BLOCK,
  appendAgentDiscoveryBlock,
} = require("../../next-sitemap.config");

type GlossaryTerm = {
  id: string;
  term: string;
  canonical_path?: string;
  related_paths?: string[];
};

function record(overrides: Record<string, unknown> = {}) {
  return {
    id: "network.example",
    kind: "route",
    title: "Example",
    aliases: ["example"],
    keywords: ["example"],
    facts: ["Example fact."],
    canonical_path: "/network",
    ...overrides,
  };
}

function helpIndex(records: unknown[]) {
  return {
    schema_version: 1,
    generated_at: "2026-06-29T09:23:18.000Z",
    commit_sha: "0123456789ab",
    base_url: "https://6529.io",
    records,
  };
}

function glossaryRecords(count: number) {
  return Array.from({ length: count }, (_value, index) =>
    record({
      id: `glossary.term-${index}`,
      kind: "glossary",
      title: `Term ${String(index).padStart(2, "0")}`,
    })
  );
}

describe("sync-agent-files", () => {
  describe("isGlossaryRecord", () => {
    it("selects records by glossary kind or glossary tag", () => {
      expect(isGlossaryRecord(record({ kind: "glossary" }))).toBe(true);
      expect(isGlossaryRecord(record({ tags: [GLOSSARY_TAG, "waves"] }))).toBe(
        true
      );
      expect(isGlossaryRecord(record({ tags: ["waves"] }))).toBe(false);
      expect(isGlossaryRecord(record())).toBe(false);
    });
  });

  describe("buildGlossaryArtifact", () => {
    it("projects glossary records sorted by term and keeps counts honest", () => {
      const records = [
        ...glossaryRecords(MIN_GLOSSARY_TERMS - 1),
        record({
          id: "waves.overview",
          title: "Waves",
          tags: ["waves", GLOSSARY_TAG],
          related_paths: ["/waves/create"],
        }),
        record({ id: "not-a-term", title: "AAA route without glossary tag" }),
      ];
      const artifact = buildGlossaryArtifact(helpIndex(records));

      expect(artifact.term_count).toBe(MIN_GLOSSARY_TERMS);
      expect(artifact.terms).toHaveLength(MIN_GLOSSARY_TERMS);
      expect(artifact.terms.map((term: GlossaryTerm) => term.id)).not.toContain(
        "not-a-term"
      );
      const titles = artifact.terms.map((term: GlossaryTerm) => term.term);
      expect([...titles].sort((a, b) => a.localeCompare(b, "en"))).toEqual(
        titles
      );
      const waves = artifact.terms.find(
        (term: GlossaryTerm) => term.id === "waves.overview"
      );
      expect(waves).toMatchObject({
        term: "Waves",
        canonical_path: "/network",
        related_paths: ["/waves/create"],
      });
      expect(artifact.generated_at).toBe("2026-06-29T09:23:18.000Z");
      expect(artifact.source).toBe("/help-index.json");
    });

    it("fails when the glossary selection collapses below the floor", () => {
      expect(() =>
        buildGlossaryArtifact(helpIndex(glossaryRecords(2)))
      ).toThrow(`at least ${MIN_GLOSSARY_TERMS}`);
    });
  });

  describe("renderLlmsTemplate", () => {
    const validTemplate = [
      "# Site",
      "Revision {{GENERATED_AT}} at {{BASE_URL}}.",
      ...REQUIRED_LLMS_PATHS.map((requiredPath: string) => `- ${requiredPath}`),
    ].join("\n");
    const replacements = {
      BASE_URL: "https://6529.io",
      GENERATED_AT: "2026-06-29T09:23:18.000Z",
    };

    it("replaces tokens and terminates with a newline", () => {
      const rendered = renderLlmsTemplate(validTemplate, replacements);
      expect(rendered).toContain(
        "Revision 2026-06-29T09:23:18.000Z at https://6529.io."
      );
      expect(rendered).not.toContain("{{");
      expect(rendered.endsWith("\n")).toBe(true);
    });

    it("fails on tokens the generator does not know", () => {
      expect(() =>
        renderLlmsTemplate(`${validTemplate}\n{{MYSTERY_TOKEN}}`, replacements)
      ).toThrow("unknown tokens: MYSTERY_TOKEN");
    });

    it("fails when a required artifact path is dropped from the template", () => {
      const withoutGlossary = validTemplate.replace("- /glossary.json", "");
      expect(() => renderLlmsTemplate(withoutGlossary, replacements)).toThrow(
        "required path: /glossary.json"
      );
    });
  });

  describe("syncAgentFiles", () => {
    let outputDir: string;

    beforeAll(() => {
      outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-files-"));
    });

    afterAll(() => {
      fs.rmSync(outputDir, { recursive: true, force: true });
    });

    it("generates a valid glossary.json and llms.txt from the real corpus", () => {
      const result = syncAgentFiles({ outputDir });

      const glossary = JSON.parse(
        fs.readFileSync(result.glossaryOutputPath, "utf8")
      );
      expect(glossary.schema_version).toBe(1);
      expect(glossary.term_count).toBe(glossary.terms.length);
      expect(glossary.term_count).toBeGreaterThanOrEqual(MIN_GLOSSARY_TERMS);
      const ids = glossary.terms.map((term: GlossaryTerm) => term.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toEqual(
        expect.arrayContaining(["network.tdh", "waves.drop"])
      );

      const llms = fs.readFileSync(result.llmsOutputPath, "utf8");
      expect(llms.startsWith("# 6529.io")).toBe(true);
      expect(llms).not.toContain("{{");
      for (const requiredPath of REQUIRED_LLMS_PATHS) {
        expect(llms).toContain(requiredPath);
      }
      expect(llms).toContain("Term definitions");
      expect(llms).not.toContain(`${glossary.term_count} term`);
    });

    it("matches the committed public artifacts (run `6529 run agent-files:sync` after editing the corpus)", () => {
      const result = syncAgentFiles({ outputDir });
      const committedGlossary = fs.readFileSync(
        path.join(repoRoot, "public/glossary.json"),
        "utf8"
      );
      const committedLlms = fs.readFileSync(
        path.join(repoRoot, "public/llms.txt"),
        "utf8"
      );
      expect(fs.readFileSync(result.glossaryOutputPath, "utf8")).toBe(
        committedGlossary
      );
      expect(fs.readFileSync(result.llmsOutputPath, "utf8")).toBe(
        committedLlms
      );
    });
  });

  describe("published help-index.json", () => {
    it("keeps the committed production corpus aligned with environment-filtered source records", () => {
      const source = JSON.parse(
        fs.readFileSync(path.join(repoRoot, "ops/help/help-index.json"), "utf8")
      );
      const published = JSON.parse(
        fs.readFileSync(path.join(repoRoot, "public/help-index.json"), "utf8")
      );
      const expectedProduction = {
        ...source,
        records: source.records
          .filter(
            (record: { environments?: string[] }) =>
              record.environments === undefined ||
              record.environments.includes("production")
          )
          .map(
            ({
              environments: _environments,
              ...record
            }: {
              environments?: string[];
              [key: string]: unknown;
            }) => record
          ),
      };

      expect(published).toEqual(expectedProduction);
    });

    it("publishes natural multi-wallet consolidation language", () => {
      const source = JSON.parse(
        fs.readFileSync(path.join(repoRoot, "ops/help/help-index.json"), "utf8")
      );
      const published = JSON.parse(
        fs.readFileSync(path.join(repoRoot, "public/help-index.json"), "utf8")
      );
      const consolidationRecords = [source, published].map((index) =>
        index.records.find(
          (record: { id: string }) =>
            record.id === "delegation.register-consolidation-doc"
        )
      );
      const consolidationUseCaseRecords = [source, published].map((index) =>
        index.records.find(
          (record: { id: string }) =>
            record.id === "delegation.consolidation-use-cases"
        )
      );
      const consolidationRevokeRecords = [source, published].map((index) =>
        index.records.find(
          (record: { id: string }) =>
            record.id === "delegation.manage-revoke-doc"
        )
      );
      const consolidationUpdateRecords = [source, published].map((index) =>
        index.records.find(
          (record: { id: string }) =>
            record.id === "delegation.manage-update-doc"
        )
      );
      const walletManagementClarificationRecords = [source, published].map(
        (index) =>
          index.records.find(
            (record: { id: string }) =>
              record.id === "delegation.wallet-management-clarification"
          )
      );

      consolidationRecords.forEach((consolidationRecord) => {
        expect(consolidationRecord?.facts).toEqual(
          expect.arrayContaining([
            "Natural phrases such as adding, linking, pairing, or setting up another wallet refer to consolidation when the goal is for 6529 to treat wallets together for supported metrics. Since the switch-on on 30 November 2026 that means adding the wallet to your identity at /network/identity, not the Register Consolidation form.",
          ])
        );
        expect(consolidationRecord?.aliases).toEqual(
          expect.arrayContaining([
            "add another wallet",
            "add my other wallet",
            "link two wallets",
            "link my wallets",
            "pair two wallets",
            "set up multiple wallets",
          ])
        );
        expect(consolidationRecord?.aliases).not.toEqual(
          expect.arrayContaining([
            "connect another wallet",
            "connect two wallets",
            "use multiple wallets",
            "use more than one wallet",
          ])
        );
        expect(consolidationRecord?.keywords).not.toEqual(
          expect.arrayContaining([
            "add",
            "another",
            "multiple",
            "link",
            "connect",
          ])
        );
      });
      expect(consolidationRecords[1]).toEqual(consolidationRecords[0]);
      consolidationUseCaseRecords.forEach((consolidationUseCaseRecord) => {
        expect(consolidationUseCaseRecord?.aliases).toEqual(
          expect.arrayContaining([
            "wallet consolidation limit",
            "maximum consolidation group size",
            "number of wallets in a consolidation",
            "number of addresses in a consolidation",
            "wallet consolidation capacity",
          ])
        );
        expect(consolidationUseCaseRecord?.keywords).toEqual(
          expect.arrayContaining(["limit", "maximum", "capacity"])
        );
        expect(consolidationUseCaseRecord?.facts).toEqual(
          expect.arrayContaining([
            "Before the freeze on 29 November 2026: 6529 recognizes up to 4 addresses as one consolidation group, and every pair of addresses in the group must register consolidation use case #999 with each other in both directions.",
            "Before the freeze on 29 November 2026: The fourth address counts only for links registered on or after the current environment’s activation cutoff: a group of 4 counts when one of its addresses has all three of its links registered in both directions from then. Before then, groups count at most 3 addresses; groups of 2 or 3 are unchanged and older registrations stay valid.",
            "Before the freeze on 29 November 2026: Registration capacity and effective counted group size are different: users can create records involving more addresses, but no more than 4 addresses count together, and when links conflict the newest confirmed link wins.",
          ])
        );
      });
      expect(consolidationUseCaseRecords[1]).toEqual(
        consolidationUseCaseRecords[0]
      );
      const staleConsolidationLimitFacts = published.records
        .flatMap((record: { facts: string[] }) => record.facts)
        .filter((fact: string) =>
          /up to 3 addresses|last 3 addresses|no more than 3 addresses/i.test(
            fact
          )
        );
      expect(staleConsolidationLimitFacts).toEqual([]);
      consolidationRevokeRecords.forEach((consolidationRevokeRecord) => {
        expect(consolidationRevokeRecord?.aliases).toEqual(
          expect.arrayContaining([
            "remove wallet from consolidation",
            "unlink consolidated wallet",
            "detach wallet from consolidation",
          ])
        );
      });
      expect(consolidationRevokeRecords[1]).toEqual(
        consolidationRevokeRecords[0]
      );
      consolidationUpdateRecords.forEach((consolidationUpdateRecord) => {
        expect(consolidationUpdateRecord?.aliases).toEqual(
          expect.arrayContaining([
            "replace wallet in consolidation",
            "swap a consolidated wallet",
            "change wallet in consolidation",
          ])
        );
      });
      expect(consolidationUpdateRecords[1]).toEqual(
        consolidationUpdateRecords[0]
      );
      walletManagementClarificationRecords.forEach((record) => {
        expect(record?.aliases).toEqual(
          expect.arrayContaining([
            "connect another wallet",
            "connect two wallets",
            "wallet connection or consolidation",
          ])
        );
        expect(record?.facts).toEqual(
          expect.arrayContaining([
            "Connecting another wallet to the site is different from consolidating wallets so 6529 treats them together for supported metrics.",
            "Removing or replacing the currently connected wallet is different from changing an on-chain consolidation record.",
            "If the goal is to stop wallets being treated together: since the switch-on on 30 November 2026 a wallet leaves the identity at /network/identity by signing for itself. Revoking an NFTDelegation consolidation record in Manage by Collection no longer changes the identity.",
            "If the goal is to replace an address: since the switch-on on 30 November 2026, add the new wallet to the identity at /network/identity (both wallets sign) and have the old wallet leave by signing for itself. Update in View/Manage changes only the NFTDelegation contract record.",
          ])
        );
        expect(record?.related_paths).toEqual(
          expect.arrayContaining([
            "/safe-collecting/faq/manage-revoke",
            "/safe-collecting/faq/manage-update",
          ])
        );
      });
      expect(walletManagementClarificationRecords[1]).toEqual(
        walletManagementClarificationRecords[0]
      );
    });
  });

  describe("robots.txt agent discovery block", () => {
    it("appends the block after the generated directives", () => {
      const generated =
        "# *\nUser-agent: *\nAllow: /\n\n# Sitemaps\nSitemap: https://6529.io/sitemap.xml\n";
      const transformed = appendAgentDiscoveryBlock(generated);
      expect(transformed).toBe(
        `${generated}\n${AGENT_DISCOVERY_ROBOTS_BLOCK}\n`
      );
      expect(transformed).toContain("https://6529.io/llms.txt");
    });

    it("matches the committed public/robots.txt", () => {
      const committed = fs.readFileSync(
        path.join(repoRoot, "public/robots.txt"),
        "utf8"
      );
      expect(committed.endsWith(`\n${AGENT_DISCOVERY_ROBOTS_BLOCK}\n`)).toBe(
        true
      );
    });
  });
});

export {};
