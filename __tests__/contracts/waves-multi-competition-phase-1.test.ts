import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";
import { ApiCompetitionComputedPhase } from "@/generated/models/ApiCompetitionComputedPhase";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";

const projectRoot = path.resolve(__dirname, "../..");
const phaseZeroRoot = path.join(
  projectRoot,
  "ops/roadmap/waves-multi-competition/phase-0/baseline"
);

type JsonObject = Record<string, any>;

// GET /drops/{dropId} was retired with these on 4 December 2026 and served
// again from 17 December (backend #2932) for outside clients; it is checked
// against its Phase 0 contract like the other active reads.
const retiredDropGets = new Set([
  "/boosted-drops/",
  "/curated-profile-wave-drops",
  "/drops/{dropId}/boosts",
]);

// Cached clients still request the empty tokens page. Other reads refuse access.
const disabledXTdhGets = new Set([
  "/xtdh/stats",
  "/xtdh/grants/{id}/tokens",
  "/xtdh/tokens/{contract}/{token}/contributors",
  "/xtdh/grantees",
  "/xtdh/stats/{identity}",
  "/xtdh/grants",
  "/xtdh/grants/{id}",
  "/xtdh/collections",
  "/xtdh/tokens",
]);

function pathParameterNames(operation: JsonObject): string[] {
  return ((operation["parameters"] ?? []) as JsonObject[])
    .filter((parameter) => parameter["in"] === "path")
    .map((parameter) => String(parameter["name"]))
    .sort((a, b) => a.localeCompare(b));
}

function disabledXTdhGetFailures(
  route: string,
  accepted: JsonObject,
  candidate: JsonObject
): string[] {
  const failures: string[] = [];
  if (candidate["operationId"] !== accepted["operationId"]) {
    failures.push(`GET ${route} operationId changed`);
  }
  if (candidate["deprecated"] !== true) {
    failures.push(`GET ${route} is not deprecated`);
  }
  if (
    pathParameterNames(candidate).join() !== pathParameterNames(accepted).join()
  ) {
    failures.push(`GET ${route} path parameters changed`);
  }
  const responses = candidate["responses"] ?? {};
  const statuses = Object.keys(responses);
  if (route === "/xtdh/tokens") {
    const page = responses["200"]?.content?.["application/json"]?.schema;
    if (
      statuses.join() !== "200" ||
      page?.$ref !== "#/components/schemas/ApiXTdhTokensPage" ||
      !candidate["description"]?.includes("empty final page")
    ) {
      failures.push(
        "GET /xtdh/tokens must document the empty compatibility page"
      );
    }
    return failures;
  }
  const schemaRef =
    responses["423"]?.content?.["application/json"]?.schema?.$ref;
  if (
    statuses.join() !== "423" ||
    schemaRef !== "#/components/schemas/ApiXTdhDisabledError"
  ) {
    failures.push(`GET ${route} must document only the 423 xTDH refusal`);
  }
  return failures;
}

function readJson(file: string): JsonObject {
  return JSON.parse(fs.readFileSync(path.join(phaseZeroRoot, file), "utf8"));
}

function sourceFiles(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name) ? [file] : [];
  });
}

describe("waves multi-competition Phase 1 frontend contract", () => {
  it("keeps the active Phase 0 GET operations and accepts the retired reads", () => {
    const baseline = readJson("public-get-openapi-snapshot.json");
    const current = parse(
      fs.readFileSync(path.join(projectRoot, "openapi.yaml"), "utf8")
    ) as JsonObject;
    const failures: string[] = [];
    let count = 0;
    for (const [route, pathItem] of Object.entries(
      baseline.paths as JsonObject
    )) {
      const accepted = (pathItem as JsonObject).get;
      if (!accepted) continue;
      count++;
      const candidate = current.paths?.[route]?.get;
      if (retiredDropGets.has(route)) {
        expect(candidate).toBeUndefined();
        continue;
      }
      if (!candidate) {
        failures.push(`GET ${route} is missing`);
        continue;
      }
      if (disabledXTdhGets.has(route)) {
        failures.push(...disabledXTdhGetFailures(route, accepted, candidate));
        continue;
      }
      if (candidate.operationId !== accepted.operationId) {
        failures.push(`GET ${route} operationId changed`);
      }
      for (const status of Object.keys(accepted.responses ?? {})) {
        if (!candidate.responses?.[status]) {
          failures.push(`GET ${route} response ${status} is missing`);
        }
      }
    }
    expect(count).toBe(183);
    expect(failures).toEqual([]);
  });

  it("marks every xTDH read as deprecated", () => {
    const baseline = readJson("public-get-openapi-snapshot.json");
    const current = parse(
      fs.readFileSync(path.join(projectRoot, "openapi.yaml"), "utf8")
    ) as JsonObject;
    const baselinePaths = baseline["paths"];
    const currentPaths = (current["paths"] ?? {}) as JsonObject;
    const routes = [...disabledXTdhGets];
    for (const route of routes) {
      expect(baselinePaths[route]?.get).toBeDefined();
      expect(currentPaths[route]?.get?.deprecated).toBe(true);
    }
    const allXTdhGets = Object.entries(currentPaths)
      .filter(([route, item]) => route.startsWith("/xtdh/") && item.get)
      .map(([route]) => route)
      .sort((a, b) => a.localeCompare(b));
    expect(allXTdhGets).toEqual([...routes].sort((a, b) => a.localeCompare(b)));
  });

  it("preserves the old wave/drop discriminators and generated field maps", () => {
    expect(Object.values(ApiWaveType)).toEqual(["APPROVE", "RANK", "CHAT"]);
    expect(Object.values(ApiDropType)).toEqual([
      "CHAT",
      "PARTICIPATORY",
      "WINNER",
    ]);
    expect(ApiWave.attributeTypeMap.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        "id",
        "serial_no",
        "voting",
        "participation",
        "chat",
        "wave",
        "pauses",
      ])
    );
  });

  it("compiles the approved native model without exposing routing internals", () => {
    const competition: ApiCompetition = {
      id: "10000000-0000-4000-8000-000000000001",
      chain_id: null,
      wave_id: "wave-hub",
      type: ApiCompetitionType.Rank,
      title: "Competition",
      description: null,
      lifecycle: ApiCompetitionLifecycle.Published,
      computed_phase: ApiCompetitionComputedPhase.Upcoming,
      config_version: 1,
      participation: {
        group_id: null,
        signature_required: false,
        max_entries_per_participant: null,
        required_metadata: [],
        required_media: [],
        submission_type: null,
        identity_submission_strategy: null,
        identity_submission_duplicates: null,
        starts_at: null,
        ends_at: null,
        terms: null,
      },
      voting: {
        group_id: null,
        credit_type: "TDH",
        credit_scope: "WAVE",
        credit_category: null,
        credit_creditor: null,
        credit_nfts: [],
        signature_required: false,
        starts_at: null,
        ends_at: null,
        max_votes_per_identity_to_entry: null,
        forbid_negative_votes: false,
      },
      decisions: {
        strategy: null,
        next_decision_time: null,
        winning_min_threshold: null,
        winning_max_threshold: null,
        winning_threshold_min_duration_ms: 0,
        max_winners: null,
        time_lock_ms: null,
      },
      winners: {
        max_winners: null,
        winning_min_threshold: null,
        winning_max_threshold: null,
        winning_threshold_min_duration_ms: 0,
      },
      outcome_config: [],
      capabilities: [ApiCompetitionCapability.MainStage],
      permissions: {
        view: true,
        submit: false,
        vote: false,
        administer: false,
      },
      created_at: 1,
      updated_at: 1,
      published_at: null,
      ended_at: null,
      cancelled_at: null,
      archived_at: null,
      stays_on_site: true,
    };
    const fields = ApiCompetition.attributeTypeMap.map(({ name }) => name);
    expect(competition.id).toBeTruthy();
    expect(fields).not.toContain("storage_mode");
    expect(fields).not.toContain("execution_mode");
    expect(fields).not.toContain("current");
  });

  it("keeps native hubs chat-safe and the immutable primary fixture explicit", () => {
    const fixtures = readJson("representative-fixtures.json")
      .cases as Array<JsonObject>;
    const nativeHub = fixtures.find(
      ({ id }) => id === "native-hub-one-competition-legacy-chat-projection"
    );
    const mixed = fixtures.find(
      ({ id }) => id === "legacy-wave-with-additional-native-competition"
    );
    expect(nativeHub?.wave).toMatchObject({
      type: "CHAT",
      legacy_primary_competition_id: null,
    });
    expect(nativeHub?.legacy_assertions).toMatchObject({
      "wave.wave.type": "CHAT",
      "drop-native-one.drop_type": "CHAT",
      "drop-native-one.rank": null,
    });
    expect(mixed?.legacy_assertions).toMatchObject({
      selected_competition_id: "competition-original",
      "must_not_select_competition-newer": true,
    });
  });

  it("keeps native competition transport out of legacy drop and vote consumers", () => {
    // Native competition rollout intentionally adds v3 consumers. Existing drop
    // transports must still retain their legacy wave/drop contract. Capability
    // metadata selects the same rich renderers for native entries and is not transport.
    const roots = [
      "components/waves/drops",
      "components/waves/drop",
      "components/waves/voting",
    ];
    const violations = roots
      .flatMap((root) => sourceFiles(path.join(projectRoot, root)))
      .filter((file) =>
        /ApiCompetition(?!Capability\b)|ApiWaveV3|v3\/waves/.test(
          fs.readFileSync(file, "utf8")
        )
      )
      .map((file) => path.relative(projectRoot, file));
    expect(violations).toEqual([]);
  });
});
