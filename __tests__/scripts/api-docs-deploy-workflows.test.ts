import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

type Step = {
  name?: string;
  run?: string;
  env?: Record<string, string>;
};

const readSteps = (file: string, job: string): Step[] => {
  const workflow = YAML.parse(
    fs.readFileSync(
      path.join(process.cwd(), ".github", "workflows", file),
      "utf8"
    )
  );
  return workflow.jobs[job].steps;
};

describe("API docs in deploy builds", () => {
  it.each([
    [
      "deploy-staging.yml",
      "build-staging-artifact",
      "Build and package exact staging bytes",
    ],
    [
      "production-build-artifact.yml",
      "build-production-artifact",
      "Build exact production bytes",
    ],
  ])(
    "%s bundles the docs into public/ after the install and before the app build",
    (file, job, buildStepName) => {
      const steps = readSteps(file, job);
      const indexOf = (name: string) =>
        steps.findIndex((step) => step.name === name);
      const bundle = indexOf("Bundle the API docs for /tools/api");

      expect(bundle).toBeGreaterThan(indexOf("Install frozen dependencies"));
      expect(bundle).toBeLessThan(indexOf(buildStepName));
      expect(steps[bundle]!.run).toBe("./bin/6529 run api-docs:bundle");
      // The docs install runs through Socket Firewall like the app's.
      expect(steps[bundle]!.env?.["SFW_BIN"]).toBe(
        "${{ steps.socket-firewall.outputs.firewall-path-binary }}"
      );
    }
  );
});
