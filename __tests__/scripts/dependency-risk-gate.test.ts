/** @jest-environment node */

type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

type FetchPackageInfo = (
  name: string,
  version: string
) => Promise<{
  publishedAt: Date | null;
  scripts: Record<string, string>;
  error?: string | null;
}>;

type AnalyzeDependencyRisk = (options: {
  basePackageJson: PackageJson;
  headPackageJson: PackageJson;
  baseLockfileText: string;
  headLockfileText: string;
  now: string;
  isDependabot: boolean;
  fetchPackageInfo?: FetchPackageInfo;
}) => Promise<{
  riskLevel: string;
  autoMergeEligible: boolean;
  labels: string[];
  eligibilityBlockers: string[];
  packageAgeFindings: { ageMs: number | null; status: string }[];
}>;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { analyzeDependencyRisk, buildMarkdownSummary } =
  require("../../scripts/dependency-risk-gate.cjs") as {
    analyzeDependencyRisk: AnalyzeDependencyRisk;
    buildMarkdownSummary: (
      result: Awaited<ReturnType<AnalyzeDependencyRisk>>
    ) => string;
  };

const NOW = "2026-06-11T00:00:00.000Z";
const OLD_ENOUGH = new Date("2026-05-01T00:00:00.000Z");
const JUST_PUBLISHED = new Date("2026-06-10T23:59:58.000Z");

function packageJson(
  dependencies: Record<string, string>,
  devDependencies: Record<string, string>
): PackageJson {
  return { dependencies, devDependencies };
}

function lockfile(
  entries: Array<string | [string, { requiresBuild?: boolean }]>
) {
  const packageEntries = entries
    .map((entry) => {
      const [key, options] = Array.isArray(entry) ? entry : [entry, {}];
      return [
        `  ${key}:`,
        "    resolution: {integrity: sha512-test}",
        options.requiresBuild ? "    requiresBuild: true" : null,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  return [
    "lockfileVersion: '9.0'",
    "",
    "packages:",
    packageEntries,
    "",
    "snapshots:",
    "",
  ].join("\n");
}

function fetchInfo(
  publishedAt: Date | null = OLD_ENOUGH,
  scripts: Record<string, string> = {}
): FetchPackageInfo {
  return jest.fn(async () => ({
    publishedAt,
    scripts,
    error: null,
  }));
}

async function analyze(overrides: {
  basePackageJson: PackageJson;
  headPackageJson: PackageJson;
  baseLockfileText: string;
  headLockfileText: string;
  fetchPackageInfo?: FetchPackageInfo;
}) {
  return analyzeDependencyRisk({
    now: NOW,
    isDependabot: true,
    fetchPackageInfo: overrides.fetchPackageInfo ?? fetchInfo(),
    ...overrides,
  });
}

describe("dependency-risk-gate", () => {
  it("marks a clean dev-only patch update as an auto-merge candidate", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "3.8.2" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@3.8.2"]),
    });

    expect(result.riskLevel).toBe("low");
    expect(result.autoMergeEligible).toBe(true);
    expect(result.labels).toEqual(
      expect.arrayContaining([
        "risk:low",
        "deps:dev-only",
        "deps:patch",
        "auto-merge:candidate",
      ])
    );
  });

  it("blocks dependency downgrades", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.2" }),
      headPackageJson: packageJson({}, { prettier: "3.8.1" }),
      baseLockfileText: lockfile(["prettier@3.8.2"]),
      headLockfileText: lockfile(["prettier@3.8.1"]),
    });

    expect(result.riskLevel).toBe("high");
    expect(result.autoMergeEligible).toBe(false);
    expect(result.labels).toEqual(
      expect.arrayContaining(["risk:high", "deps:mixed", "auto-merge:blocked"])
    );
    expect(result.eligibilityBlockers.join("\n")).toContain(
      "Dependency downgrade detected: prettier 3.8.2 -> 3.8.1."
    );
  });

  it("blocks runtime patch updates", async () => {
    const result = await analyze({
      basePackageJson: packageJson({ clsx: "2.1.1" }, {}),
      headPackageJson: packageJson({ clsx: "2.1.2" }, {}),
      baseLockfileText: lockfile(["clsx@2.1.1"]),
      headLockfileText: lockfile(["clsx@2.1.2"]),
    });

    expect(result.riskLevel).toBe("medium");
    expect(result.autoMergeEligible).toBe(false);
    expect(result.labels).toEqual(
      expect.arrayContaining([
        "risk:medium",
        "deps:runtime",
        "auto-merge:blocked",
      ])
    );
  });

  it("classifies major updates as high risk", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "4.0.0" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@4.0.0"]),
    });

    expect(result.riskLevel).toBe("high");
    expect(result.labels).toEqual(
      expect.arrayContaining(["risk:high", "deps:major", "auto-merge:blocked"])
    );
  });

  it("classifies high-risk package updates as high risk", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { eslint: "9.39.4" }),
      headPackageJson: packageJson({}, { eslint: "9.39.5" }),
      baseLockfileText: lockfile(["eslint@9.39.4"]),
      headLockfileText: lockfile(["eslint@9.39.5"]),
    });

    expect(result.riskLevel).toBe("high");
    expect(result.labels).toEqual(
      expect.arrayContaining(["risk:high", "deps:patch", "auto-merge:blocked"])
    );
  });

  it("blocks new direct dependencies", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, {}),
      headPackageJson: packageJson({}, { "new-tool": "1.0.0" }),
      baseLockfileText: lockfile([]),
      headLockfileText: lockfile(["new-tool@1.0.0"]),
    });

    expect(result.autoMergeEligible).toBe(false);
    expect(result.labels).toEqual(
      expect.arrayContaining(["deps:new-package", "auto-merge:blocked"])
    );
  });

  it("blocks lockfile transitive additions", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "3.8.2" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@3.8.2", "ansi-regex@6.2.2"]),
    });

    expect(result.riskLevel).toBe("medium");
    expect(result.autoMergeEligible).toBe(false);
    expect(result.labels).toEqual(
      expect.arrayContaining(["deps:new-package", "auto-merge:blocked"])
    );
  });

  it("blocks install script exposure", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "3.8.2" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@3.8.2"]),
      fetchPackageInfo: fetchInfo(OLD_ENOUGH, {
        postinstall: "node install.js",
      }),
    });

    expect(result.riskLevel).toBe("high");
    expect(result.autoMergeEligible).toBe(false);
    expect(result.labels).toEqual(
      expect.arrayContaining(["deps:install-script", "auto-merge:blocked"])
    );
  });

  it("reports publication age without delaying a clean patch", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "3.8.2" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@3.8.2"]),
      fetchPackageInfo: fetchInfo(JUST_PUBLISHED),
    });

    expect(result.riskLevel).toBe("low");
    expect(result.autoMergeEligible).toBe(true);
    expect(result.packageAgeFindings[0]).toMatchObject({
      ageMs: 2000,
      status: "known",
    });
    expect(buildMarkdownSummary(result)).toContain(
      "2026-06-10T23:59:58.000Z | <1 minute"
    );
  });

  it.each([null, new Date("invalid"), new Date("2026-06-11T00:01:00Z")])(
    "blocks unverifiable publication dates (%s)",
    async (publishedAt) => {
      const result = await analyze({
        basePackageJson: packageJson({}, { prettier: "3.8.1" }),
        headPackageJson: packageJson({}, { prettier: "3.8.2" }),
        baseLockfileText: lockfile(["prettier@3.8.1"]),
        headLockfileText: lockfile(["prettier@3.8.2"]),
        fetchPackageInfo: fetchInfo(publishedAt),
      });

      expect(result.riskLevel).toBe("high");
      expect(result.autoMergeEligible).toBe(false);
      expect(buildMarkdownSummary(result)).toContain("(unknown)");
    }
  );

  const analyzeRegistryPatch = () =>
    analyzeDependencyRisk({
      now: NOW,
      isDependabot: true,
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "3.8.2" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@3.8.2"]),
    });
  const versions = {
    "3.8.2": { version: "3.8.2", scripts: { postinstall: "build" } },
  };
  const time = { "3.8.2": JUST_PUBLISHED.toISOString() };

  it.each([
    { timestamp: "2024-02-29T00:00:00Z", eligible: true },
    { timestamp: "2026-06-10T20:29:58.12-0330", eligible: true },
    { timestamp: "2026-06-11T01:59:58.000+02:00", eligible: true },
    { timestamp: "2026-02-30T00:00:00.000Z", eligible: false },
    { timestamp: "2026-02-29T23:59:00-01:00", eligible: false },
    { timestamp: "2026-04-31T00:00:00Z", eligible: false },
    { timestamp: "2026-04-30T24:00:00Z", eligible: false },
    { timestamp: "2026-04-30T00:00:00+99:00", eligible: false },
    { timestamp: "2026-04-30", eligible: false },
  ])(
    "checks registry publication time $timestamp",
    async ({ timestamp, eligible }) => {
      const metadata = {
        versions: { "3.8.2": { version: "3.8.2" } },
        time: { "3.8.2": timestamp },
      };
      const fetchMock = jest
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response(JSON.stringify(metadata)));
      try {
        const result = await analyzeRegistryPatch();
        expect(result.autoMergeEligible).toBe(eligible);
        expect(result.packageAgeFindings[0]?.status).toBe(
          eligible ? "known" : "unknown"
        );
      } finally {
        fetchMock.mockRestore();
      }
    }
  );

  it.each([
    {
      reason: "a new install script",
      metadata: { versions, time },
      age: "known",
    },
    {
      reason: "a missing date with an install script",
      metadata: { versions },
      age: "unknown",
    },
    {
      reason: "an invalid calendar date with an install script",
      metadata: { versions, time: { "3.8.2": "2026-02-30T00:00:00.000Z" } },
      age: "unknown",
    },
    {
      reason: "a date without matching version metadata",
      metadata: { time },
      age: "unknown",
    },
    {
      reason: "a mismatched registry version with an install script",
      metadata: {
        versions: {
          "3.8.2": { version: "3.8.1", scripts: { postinstall: "build" } },
        },
        time,
      },
      age: "unknown",
    },
  ])("blocks $reason", async ({ metadata, age }) => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(metadata)));
    try {
      const result = await analyzeRegistryPatch();
      expect(fetchMock).toHaveBeenCalledWith(
        "https://registry.npmjs.org/prettier",
        expect.objectContaining({ headers: { accept: "application/json" } })
      );
      expect(result.autoMergeEligible).toBe(false);
      expect(result.labels.includes("deps:install-script")).toBe(
        "versions" in metadata
      );
      expect(result.packageAgeFindings[0]?.status).toBe(age);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it.each([
    { elapsed: 9_999, eligible: true },
    { elapsed: 10_000, eligible: false },
  ])(
    "bounds the registry body read at $elapsed ms",
    async ({ elapsed, eligible }) => {
      jest.useFakeTimers();
      const fetchMock = jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (_url, init) => {
          const response = new Response();
          jest.spyOn(response, "json").mockImplementation(async () => {
            jest.advanceTimersByTime(elapsed);
            init?.signal?.throwIfAborted();
            return { versions: { "3.8.2": { version: "3.8.2" } }, time };
          });
          return response;
        });
      try {
        const result = await analyzeRegistryPatch();
        expect(result.autoMergeEligible).toBe(eligible);
        expect(result.riskLevel).toBe(eligible ? "low" : "high");
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        fetchMock.mockRestore();
        jest.useRealTimers();
      }
    }
  );

  it("blocks when package info fetch rejects", async () => {
    const result = await analyze({
      basePackageJson: packageJson({}, { prettier: "3.8.1" }),
      headPackageJson: packageJson({}, { prettier: "3.8.2" }),
      baseLockfileText: lockfile(["prettier@3.8.1"]),
      headLockfileText: lockfile(["prettier@3.8.2"]),
      fetchPackageInfo: jest.fn(async () => {
        throw new Error("registry unavailable");
      }),
    });

    expect(result.riskLevel).toBe("high");
    expect(result.autoMergeEligible).toBe(false);
    expect(result.labels).toEqual(
      expect.arrayContaining(["risk:high", "auto-merge:blocked"])
    );
    expect(result.eligibilityBlockers.join("\n")).toContain(
      "Package publish age could not be confirmed: prettier."
    );
  });

  it("blocks when registry JSON cannot be parsed", async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn(async () => ({
      ok: true,
      json: async () => {
        throw new Error("malformed registry response");
      },
    })) as jest.MockedFunction<typeof fetch>;
    globalThis.fetch = fetchMock;

    try {
      const result = await analyzeRegistryPatch();

      expect(result.riskLevel).toBe("high");
      expect(result.autoMergeEligible).toBe(false);
      expect(result.labels).toEqual(
        expect.arrayContaining(["risk:high", "auto-merge:blocked"])
      );
      expect(result.eligibilityBlockers.join("\n")).toContain(
        "Package publish age could not be confirmed: prettier."
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
