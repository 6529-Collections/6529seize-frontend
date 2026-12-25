import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type PublicPolicy = {
  validateArguments: (args: string[]) => void;
  validateEnvironment: (environment: NodeJS.ProcessEnv) => void;
  validateLockfile: (text: string) => void;
  validatePackageJson: (text: string) => void;
  validateRepositoryFiles: (repositoryRoot: string) => void;
  validateWorkspace: (text: string) => void;
};

type SecurePackageRunner = {
  parseSecureInvocationArguments: (args: string[]) => {
    args: string[];
    pnpmBinary: string;
    repositoryRoot: string;
  };
  quoteWindowsShellArgument: (value: string) => string;
  resolveSfwCommand: (environment: NodeJS.ProcessEnv) => string;
  runSecurePnpm: (options: {
    args: string[];
    environment: NodeJS.ProcessEnv;
    pnpmBinary: string;
    repositoryRoot: string;
    spawn: jest.Mock;
    platform: NodeJS.Platform;
  }) => number;
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const policy =
  require("../../scripts/public-package-policy.cjs") as PublicPolicy;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const runner =
  require("../../scripts/run-secure-pnpm.cjs") as SecurePackageRunner;

const repositoryRoot = process.cwd();

describe("public package policy", () => {
  it("validates public dependencies without a required release CLI", () => {
    expect(() => policy.validateRepositoryFiles(repositoryRoot)).not.toThrow();

    const manifest = JSON.parse(
      fs.readFileSync(path.join(repositoryRoot, "package.json"), "utf8")
    ) as Record<string, unknown>;
    const npmrc = fs.readFileSync(path.join(repositoryRoot, ".npmrc"), "utf8");
    const lockfile = fs.readFileSync(
      path.join(repositoryRoot, "pnpm-lock.yaml"),
      "utf8"
    );

    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      expect(manifest[section] ?? {}).not.toHaveProperty(
        "@6529-collections/release-request"
      );
    }
    const workspace = fs.readFileSync(
      path.join(repositoryRoot, "pnpm-workspace.yaml"),
      "utf8"
    );
    expect(workspace).toContain("minimumReleaseAge: 0");
    expect(lockfile).not.toContain("@6529-collections/release-request");
    expect(npmrc).not.toContain("_authToken");
    expect(npmrc).not.toContain("npm.pkg.github.com");
    expect(lockfile).not.toContain("npm.pkg.github.com");
  });

  it.each([
    "pnpm_config_registry",
    "PNPM_CONFIG_NPMRC_AUTH_FILE",
    "pnpm_config_store_dir",
    "pnpm_config_global_pnpmfile",
    "pnpm_config_dangerously_allow_all_builds",
    "pnpm_config_verify_deps_before_run",
    "PnPm-CoNfIg-SAVE-EXACT",
  ])("rejects a pnpm setting supplied via %s", (key) => {
    expect(() =>
      policy.validateEnvironment({ NODE_ENV: "test", [key]: "true" })
    ).toThrow("package environment override is not allowed");
  });

  it("keeps registry and credential overrides outside package commands", () => {
    expect(() => policy.validateArguments(["install", "--registry=x"])).toThrow(
      "pnpm option is not allowed"
    );
    for (const option of [
      "-C",
      "-g",
      "-w",
      "--filter=app",
      "--filter-prod=app",
      "--ignore-workspace",
      "-r",
      "--recursive",
      "--config.dangerously-allow-all-builds=true",
      "--allow-build=unreviewed-package",
      "--global-pnpmfile=hook.cjs",
    ]) {
      expect(() => policy.validateArguments(["install", option])).toThrow(
        "pnpm option is not allowed"
      );
    }
    for (const option of [
      "-Dg",
      "-Dr",
      "--rec",
      "--dangerously-allow-all-b=true",
    ]) {
      expect(() =>
        policy.validateArguments(["add", option, "package"])
      ).toThrow("pnpm option is not allowed");
    }
    expect(() =>
      policy.validateArguments(["add", "-D", "package"])
    ).not.toThrow();
    expect(() =>
      policy.validateArguments(["install", "--frozen-lockfile", "--prod"])
    ).not.toThrow();
    expect(() => policy.validateArguments(["audit", "--fix"])).not.toThrow();
    expect(() =>
      policy.validateArguments([
        "audit",
        "--prod",
        "--audit-level=high",
        "--json",
      ])
    ).not.toThrow();
    for (const option of [
      "--registry=x",
      "--audit-level=low",
      "--audit-level",
      "--ignore-registry-errors",
      "--ignore-unfixable",
      "--ignore=CVE-2026-0001",
      "--config.userconfig=x",
    ]) {
      expect(() => policy.validateArguments(["audit", option])).toThrow(
        "pnpm option is not allowed"
      );
    }
    expect(() =>
      policy.validateArguments(["install", "--config.userconfig=x"])
    ).toThrow("pnpm option is not allowed");
    expect(() =>
      policy.validateArguments(["add", "https://packages.example/pkg.tgz"])
    ).toThrow("direct dependency source is not allowed");
    expect(() =>
      policy.validateArguments([
        "add",
        "package@https://packages.example/pkg.tgz",
      ])
    ).toThrow("direct dependency source is not allowed");
    expect(() =>
      policy.validateArguments(["add", "package@workspace:*"])
    ).toThrow("direct dependency source is not allowed");
    expect(() =>
      policy.validateArguments(["add", "package@//packages.example/pkg.tgz"])
    ).toThrow("direct dependency source is not allowed");
    expect(() =>
      policy.validateArguments(["add", "alias@npm:package@1.2.3"])
    ).toThrow("direct dependency source is not allowed");
    for (const source of [
      "owner/repository",
      "./package",
      "../package.tgz",
      "package.tgz",
      "git@github.com:owner/repository.git",
      "ssh://git@github.com/owner/repository.git",
    ]) {
      expect(() => policy.validateArguments(["add", source])).toThrow(
        "direct dependency source is not allowed"
      );
    }
    expect(() =>
      policy.validateArguments(["add", "@reviewed-scope/package@1.2.3"])
    ).not.toThrow();
    for (const option of ["--latest", "-L"]) {
      expect(() => policy.validateArguments(["update", option])).toThrow(
        "pnpm option is not allowed"
      );
    }
    expect(() =>
      policy.validateEnvironment({
        NODE_ENV: "test",
        npm_config_registry: "https://example.com",
      })
    ).toThrow("package environment override is not allowed");
    expect(() =>
      policy.validateEnvironment({
        NODE_ENV: "test",
        npm_config_global_pnpmfile: "/tmp/hook.cjs",
      })
    ).toThrow("package environment override is not allowed");
    expect(() =>
      policy.validateEnvironment({
        NODE_ENV: "test",
        npm_config_store_dir: "relative-store",
      })
    ).toThrow("package store directory must be absolute");
    expect(() =>
      policy.validateEnvironment({
        NODE_ENV: "test",
        npm_config_dangerously_allow_all_builds: "true",
      })
    ).toThrow("package environment override is not allowed");
    expect(() =>
      policy.validateEnvironment({
        NODE_ENV: "test",
        "npm_config_//registry.npmjs.org/:_authToken": "secret",
      })
    ).toThrow("package environment override is not allowed");
    expect(() =>
      policy.validateEnvironment({
        NODE_ENV: "test",
        NODE_TLS_REJECT_UNAUTHORIZED: "0",
      })
    ).toThrow("NODE_TLS_REJECT_UNAUTHORIZED cannot disable TLS checks");
  });

  it("rejects an unreviewed package manifest", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(repositoryRoot, "package.json"), "utf8")
    ) as {
      devDependencies: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };

    expect(() =>
      policy.validatePackageJson(JSON.stringify(manifest))
    ).not.toThrow();
    const manifestWithPnpm = {
      ...manifest,
      pnpm: { configDependencies: { "hook-package": "1.0.0" } },
    };
    expect(() =>
      policy.validatePackageJson(JSON.stringify(manifestWithPnpm))
    ).toThrow("package.json pnpm settings are not allowed");

    const manifestWithDependenciesMeta = {
      ...manifest,
      dependenciesMeta: { "unreviewed-package": { built: true } },
    };
    expect(() =>
      policy.validatePackageJson(JSON.stringify(manifestWithDependenciesMeta))
    ).toThrow("package.json dependency build settings are not allowed");

    const manifestWithAlias = {
      ...manifest,
      dependencies: {
        "package-alias": "npm:package@1.2.3",
      },
    };
    expect(() =>
      policy.validatePackageJson(JSON.stringify(manifestWithAlias))
    ).toThrow(
      "package.json direct dependency source is not allowed: package-alias"
    );

    const manifestWithDirectSource = {
      ...manifest,
      dependencies: {
        sharp: "https://example.invalid/sharp.tgz",
      },
    };
    expect(() =>
      policy.validatePackageJson(JSON.stringify(manifestWithDirectSource))
    ).toThrow("package.json direct dependency source is not allowed: sharp");
  });

  it.each([
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ])(
    "applies ordinary public package rules to the removed CLI in %s",
    (section) => {
      const manifest = JSON.parse(
        fs.readFileSync(path.join(repositoryRoot, "package.json"), "utf8")
      ) as Record<string, unknown>;
      expect(() =>
        policy.validatePackageJson(
          JSON.stringify({
            ...manifest,
            [section]: { "@6529-collections/release-request": "0.0.5" },
          })
        )
      ).not.toThrow();
    }
  );

  it.each([".", "standalone/api-docs", ".deepsec"])(
    "requires an explicit zero package delay in %s",
    (root) => {
      const workspace = fs.readFileSync(
        path.join(repositoryRoot, root, "pnpm-workspace.yaml"),
        "utf8"
      );
      expect(() => policy.validateWorkspace(workspace)).not.toThrow();
      const setting = "minimumReleaseAge: 0";
      expect(() =>
        policy.validateWorkspace(workspace.replace(setting, "# " + setting))
      ).toThrow("must contain minimumReleaseAge");
      for (const age of ["1440", "10080", "-1", "false"]) {
        expect(() =>
          policy.validateWorkspace(
            workspace.replace(setting, "minimumReleaseAge: " + age)
          )
        ).toThrow("must explicitly set minimumReleaseAge to 0");
      }
      expect(() =>
        policy.validateWorkspace(
          workspace +
            '\nminimumReleaseAgeExclude:\n  - "@6529-collections/stream-sdk"\n'
        )
      ).toThrow("setting is not allowed: minimumReleaseAgeExclude");
    }
  );

  it.each([".", "standalone/api-docs", ".deepsec"])(
    "requires the pinned pnpm and reviewed install settings in %s",
    (root) => {
      const directory = path.join(repositoryRoot, root);
      const workspace = fs.readFileSync(
        path.join(directory, "pnpm-workspace.yaml"),
        "utf8"
      );
      expect(() => policy.validateRepositoryFiles(directory)).not.toThrow();
      for (const [expected, replacement] of [
        ["saveExact: true", "saveExact: false"],
        ["blockExoticSubdeps: true", "blockExoticSubdeps: false"],
        ["verifyDepsBeforeRun: false", "verifyDepsBeforeRun: install"],
        ["pmOnFail: error", "pmOnFail: download"],
        ["useStderr: true", "useStderr: false"],
      ] as const) {
        expect(() =>
          policy.validateWorkspace(workspace.replace(expected, replacement))
        ).toThrow("must set " + expected);
      }
    }
  );

  it("rejects registry and other unapproved workspace settings", () => {
    const workspace = fs.readFileSync(
      path.join(repositoryRoot, "pnpm-workspace.yaml"),
      "utf8"
    );
    expect(() =>
      policy.validateWorkspace(`${workspace}\nregistry: https://example.com\n`)
    ).toThrow("setting is not allowed: registry");
    expect(() =>
      policy.validateWorkspace(
        `${workspace}\n"registries":\n  reviewed: https://example.com\n`
      )
    ).toThrow("setting is not allowed: registries");
    expect(() =>
      policy.validateWorkspace(`${workspace}\nglobalPnpmfile: ./hook.cjs\n`)
    ).toThrow("setting is not allowed: globalPnpmfile");
    for (const escapedSetting of [
      '"reg\\u0069stry": https://example.com',
      '"dangerouslyAllowAllBu\\u0069lds": true',
    ]) {
      expect(() =>
        policy.validateWorkspace(`${workspace}\n${escapedSetting}\n`)
      ).toThrow("quoted top-level keys cannot contain escapes");
    }
    for (const setting of [
      "configDependencies:\n  hook-package: 1.0.0",
      "dangerouslyAllowAllBuilds: true",
      "packages:\n  - .deepsec",
      "onlyBuiltDependencies:\n  - unreviewed-package",
      "ignoredBuiltDependencies:\n  - unreviewed-package",
    ]) {
      expect(() =>
        policy.validateWorkspace(`${workspace}\n${setting}\n`)
      ).toThrow("setting is not allowed");
    }
    expect(() =>
      policy.validateWorkspace(
        workspace.replace("  sharp: true", "  unreviewed-package: true")
      )
    ).toThrow("allowBuilds must contain only approved packages");
    expect(() =>
      policy.validateWorkspace(
        workspace.replace(
          "overrides:\n",
          "overrides:\n  sharp: https://example.invalid/sharp.tgz\n"
        )
      )
    ).toThrow("overrides must use registry package versions only");
    expect(() =>
      policy.validateWorkspace(
        workspace.replace("overrides:\n", "overrides:\n  <<: *defaults\n")
      )
    ).toThrow("overrides must use registry package versions only");
  });

  it("rejects unsafe lockfile resolutions", () => {
    const lockfile = fs.readFileSync(
      path.join(repositoryRoot, "pnpm-lock.yaml"),
      "utf8"
    );

    expect(() =>
      policy.validateLockfile(`${lockfile}\n# npm.pkg.github.com\n`)
    ).toThrow("cannot resolve packages from GitHub Packages");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  malicious@1.0.0:\n    resolution: {integrity: sha512-safe, tarball: https://packages.example/malicious.tgz}\n`
      )
    ).toThrow("cannot resolve a non-public tarball");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  malicious@1.0.0:\n    resolution: {repo: https://example.com/repository.git, commit: abc123}\n`
      )
    ).toThrow("unsupported package resolution");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  malicious@1.0.0:\n    "resolution": {integrity: sha512-safe, tarball: https://example.invalid/sharp.tgz}\n`
      )
    ).toThrow("unsupported package resolution");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  malicious@1.0.0:\n    "resol\\u0075tion": {integrity: sha512-safe, tarball: https://example.invalid/sharp.tgz}\n`
      )
    ).toThrow("escape sequences are not supported");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  "unreviewed-pa\\u0063kage@1.0.0":\n    resolution: {integrity: sha512-unreviewed}\n`
      )
    ).toThrow("escape sequences are not supported");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  malicious@1.0.0:\n    resolution:\n      integrity: sha512-safe\n`
      )
    ).toThrow("unsupported package resolution");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n  malicious@1.0.0:\n    resolution: &source {integrity: sha512-safe}\n  copy@1.0.0:\n    resolution: *source\n`
      )
    ).toThrow("aliases and merge keys are not supported");
    expect(() =>
      policy.validateLockfile(
        `${lockfile}\n# "resolution": ignored\n# "resol\\u0075tion": ignored\n`
      )
    ).not.toThrow();
  });

  it("rejects duplicate package mappings and missing lockfile sections", () => {
    const lockfile = fs.readFileSync(
      path.join(repositoryRoot, "pnpm-lock.yaml"),
      "utf8"
    );
    expect(() =>
      policy.validateLockfile(
        lockfile.replace(
          "packages:\n",
          "packages:\n  duplicate@1.0.0: {}\n  duplicate@1.0.0: {}\n"
        )
      )
    ).toThrow("duplicate key: duplicate@1.0.0");
    for (const section of ["importers", "packages", "snapshots"]) {
      expect(() =>
        policy.validateLockfile(lockfile.replace(`${section}:\n`, "other:\n"))
      ).toThrow("missing or invalid mapping");
    }
  });

  const itWithSymlinkSupport = process.platform === "win32" ? it.skip : it;

  itWithSymlinkSupport(
    "rejects repository policy files that are symlinks",
    () => {
      const temporaryRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "public-package-policy-")
      );
      try {
        for (const relativePath of [
          "package.json",
          "pnpm-workspace.yaml",
          "pnpm-lock.yaml",
        ]) {
          fs.copyFileSync(
            path.join(repositoryRoot, relativePath),
            path.join(temporaryRoot, relativePath)
          );
        }
        fs.symlinkSync(
          path.join(repositoryRoot, ".npmrc"),
          path.join(temporaryRoot, ".npmrc")
        );

        expect(() => policy.validateRepositoryFiles(temporaryRoot)).toThrow(
          ".npmrc must be a regular file"
        );
      } finally {
        fs.rmSync(temporaryRoot, { recursive: true, force: true });
      }
    }
  );

  it.each([".pnpmfile.cjs", ".pnpmfile.mjs", ".pnpmfile.js"])(
    "rejects project pnpm hook %s",
    (hook) => {
      const temporaryRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "public-package-policy-")
      );
      try {
        for (const relativePath of [
          ".npmrc",
          "package.json",
          "pnpm-workspace.yaml",
          "pnpm-lock.yaml",
        ]) {
          fs.copyFileSync(
            path.join(repositoryRoot, relativePath),
            path.join(temporaryRoot, relativePath)
          );
        }
        fs.writeFileSync(
          path.join(temporaryRoot, hook),
          "module.exports = {};\n"
        );

        expect(() => policy.validateRepositoryFiles(temporaryRoot)).toThrow(
          hook + " is not allowed"
        );
      } finally {
        fs.rmSync(temporaryRoot, { recursive: true, force: true });
      }
    }
  );

  it("rejects an npm lockfile before a package command starts", () => {
    const temporaryRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "public-package-policy-")
    );
    try {
      for (const relativePath of [
        ".npmrc",
        "package.json",
        "pnpm-workspace.yaml",
        "pnpm-lock.yaml",
      ]) {
        fs.copyFileSync(
          path.join(repositoryRoot, relativePath),
          path.join(temporaryRoot, relativePath)
        );
      }
      fs.writeFileSync(path.join(temporaryRoot, "package-lock.json"), "{}\n");

      expect(() => policy.validateRepositoryFiles(temporaryRoot)).toThrow(
        "package-lock.json is not allowed"
      );
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it.each([
    ["pnpm_config_verify_deps_before_run", "install"],
    ["PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN", "true"],
    ["pnpm_config_registry", "false"],
  ])("rejects %s=%s before spawning Socket", (key, value) => {
    const spawn = jest.fn(() => ({ status: 0 }));
    expect(() =>
      runner.runSecurePnpm({
        args: ["install", "--frozen-lockfile"],
        environment: { NODE_ENV: "test", [key]: value },
        pnpmBinary: process.execPath,
        repositoryRoot,
        spawn,
        platform: process.platform,
      })
    ).toThrow("package environment override is not allowed");
    expect(spawn).not.toHaveBeenCalled();
  });

  it("runs pnpm through Socket Firewall without package tokens", () => {
    const rejectedSpawn = jest.fn(() => ({ status: 0 }));
    expect(() =>
      runner.runSecurePnpm({
        args: ["install"],
        environment: {
          NODE_ENV: "test",
          npm_config_registry: "https://packages.example",
          SFW_BIN: process.execPath,
        },
        pnpmBinary: process.execPath,
        repositoryRoot,
        spawn: rejectedSpawn,
        platform: process.platform,
      })
    ).toThrow("package environment override is not allowed");
    expect(rejectedSpawn).not.toHaveBeenCalled();

    let observedConfigHome: string | undefined;
    const spawn = jest.fn(
      (
        _command: string,
        _args: string[],
        options: { env: NodeJS.ProcessEnv }
      ) => {
        observedConfigHome = options.env["XDG_CONFIG_HOME"];
        expect(observedConfigHome).toBeDefined();
        expect(fs.statSync(observedConfigHome as string).isDirectory()).toBe(
          true
        );
        return { status: 0 };
      }
    );
    const result = runner.runSecurePnpm({
      args: ["install", "--frozen-lockfile"],
      environment: {
        NODE_ENV: "test",
        NODE_AUTH_TOKEN: "old-github-package-token",
        NPM_TOKEN: "unrelated-npm-token",
        xdg_config_home: "/tmp/untrusted-pnpm-config",
        PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN: "false",
        npm_config_store_dir: path.join(repositoryRoot, ".pnpm-store"),
        SFW_BIN: process.execPath,
      },
      pnpmBinary: process.execPath,
      repositoryRoot,
      spawn,
      platform: process.platform,
    });

    expect(result).toBe(0);
    expect(spawn).toHaveBeenCalledTimes(1);
    const [, args, options] = spawn.mock.calls[0] as unknown as [
      string,
      string[],
      { env: NodeJS.ProcessEnv; shell: boolean },
    ];
    const windowsShell = process.platform === "win32";
    expect(options.shell).toBe(windowsShell);
    const expectedArgs = [process.execPath, "install", "--frozen-lockfile"];
    expect(args).toEqual(
      windowsShell ? expectedArgs.map((arg) => `"${arg}"`) : expectedArgs
    );
    expect(options.env).not.toHaveProperty("NODE_AUTH_TOKEN");
    expect(options.env).not.toHaveProperty("NPM_TOKEN");
    expect(options.env["SEIZE_SECURE_INSTALL"]).toBe("1");
    expect(options.env["npm_config_registry"]).toBe(
      "https://registry.npmjs.org/"
    );
    expect(options.env["pnpm_config_registry"]).toBe(
      "https://registry.npmjs.org/"
    );
    expect(options.env["pnpm_config_npmrc_auth_file"]).toBe(
      path.join(repositoryRoot, ".npmrc")
    );
    expect(options.env["pnpm_config_store_dir"]).toBe(
      path.join(repositoryRoot, ".pnpm-store")
    );
    expect(options.env["npm_config_userconfig"]).toBe(
      path.join(repositoryRoot, ".npmrc")
    );
    expect(options.env["npm_config_globalconfig"]).toBe(
      path.join(repositoryRoot, ".npmrc")
    );
    expect(options.env["XDG_CONFIG_HOME"]).toBe(observedConfigHome);
    expect(options.env["npm_config_store_dir"]).toBe(
      path.join(repositoryRoot, ".pnpm-store")
    );
    expect(options.env).not.toHaveProperty("xdg_config_home");
    expect(options.env).not.toHaveProperty(
      "PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN"
    );
    expect(observedConfigHome).not.toBe("/tmp/untrusted-pnpm-config");
    expect(fs.existsSync(observedConfigHome as string)).toBe(false);
  });

  it("runs a Windows pnpm JS entrypoint with Node under Socket Firewall", () => {
    const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pnpm-bin-"));
    try {
      const script = path.join(temporaryRoot, "pnpm.mjs");
      fs.writeFileSync(script, "#!/usr/bin/env node\n", { mode: 0o755 });
      const spawn = jest.fn(() => ({ status: 0 }));
      runner.runSecurePnpm({
        args: ["install", "--frozen-lockfile"],
        environment: { NODE_ENV: "test", SFW_BIN: process.execPath },
        pnpmBinary: script,
        repositoryRoot,
        spawn,
        platform: "win32",
      });
      expect(spawn).toHaveBeenCalledWith(
        '"' + process.execPath + '"',
        [
          '"' + process.execPath + '"',
          '"' + fs.realpathSync(script) + '"',
          '"install"',
          '"--frozen-lockfile"',
        ],
        expect.objectContaining({ shell: true })
      );
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("keeps supported package commands and platform boundaries explicit", () => {
    for (const args of [
      ["install", "--frozen-lockfile"],
      ["install", "--frozen-lockfile", "--prod"],
      ["add", "-D", "reviewed-package@1.0.0"],
      ["remove", "reviewed-package"],
      ["update", "reviewed-package"],
      ["audit"],
      ["audit", "--fix"],
      ["audit", "--prod", "--audit-level=high", "--json"],
    ]) {
      expect(() => policy.validateArguments(args)).not.toThrow();
    }

    const invocation = runner.parseSecureInvocationArguments([
      "--seize-secure-repository-root",
      repositoryRoot,
      "--seize-secure-pnpm-binary",
      process.execPath,
      "--",
      "install",
      "--frozen-lockfile",
    ]);
    expect(invocation).toEqual({
      args: ["install", "--frozen-lockfile"],
      pnpmBinary: fs.realpathSync(process.execPath),
      repositoryRoot: fs.realpathSync(repositoryRoot),
    });

    const windowsSpawn = jest.fn(() => ({ status: 19 }));
    expect(
      runner.runSecurePnpm({
        args: ["install", "--frozen-lockfile"],
        environment: { NODE_ENV: "test", SFW_BIN: process.execPath },
        pnpmBinary: process.execPath,
        repositoryRoot,
        spawn: windowsSpawn,
        platform: "win32",
      })
    ).toBe(19);
    expect(windowsSpawn).toHaveBeenCalledWith(
      `"${process.execPath}"`,
      [
        `"${fs.realpathSync(process.execPath)}"`,
        '"install"',
        '"--frozen-lockfile"',
      ],
      expect.objectContaining({ shell: true })
    );
    expect(() => runner.quoteWindowsShellArgument("bad%PATH%")).toThrow(
      "cannot contain shell expansion characters"
    );
    expect(() =>
      runner.resolveSfwCommand({
        NODE_ENV: "test",
        SFW_BIN: path.join(repositoryRoot, "missing-sfw"),
      })
    ).toThrow("SFW_BIN does not exist");
  });

  it("rejects an invalid repository state produced by a package command", () => {
    const temporaryRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "public-package-policy-")
    );
    try {
      for (const relativePath of [
        ".npmrc",
        "package.json",
        "pnpm-workspace.yaml",
        "pnpm-lock.yaml",
      ]) {
        fs.copyFileSync(
          path.join(repositoryRoot, relativePath),
          path.join(temporaryRoot, relativePath)
        );
      }
      const spawn = jest.fn(() => {
        fs.appendFileSync(
          path.join(temporaryRoot, "pnpm-workspace.yaml"),
          "\nregistry: https://example.invalid\n"
        );
        return { status: 0 };
      });

      expect(() =>
        runner.runSecurePnpm({
          args: ["update"],
          environment: { NODE_ENV: "test", SFW_BIN: process.execPath },
          pnpmBinary: process.execPath,
          repositoryRoot: temporaryRoot,
          spawn,
          platform: process.platform,
        })
      ).toThrow("setting is not allowed: registry");
      expect(spawn).toHaveBeenCalledTimes(1);
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("removes obsolete private-package helpers", () => {
    for (const relativePath of [
      "scripts/private-github-packages-auth.sh",
      "scripts/private-github-packages-credential.ps1",
      "scripts/private-github-packages-policy.cjs",
      "scripts/run-pnpm-with-private-github-bypass.cjs",
    ]) {
      expect(fs.existsSync(path.join(repositoryRoot, relativePath))).toBe(
        false
      );
    }
  });

  it("keeps policy loading and build approvals fail-closed", () => {
    const policySource = fs.readFileSync(
      path.join(repositoryRoot, "scripts/public-package-policy.cjs"),
      "utf8"
    );
    const dependencies = [
      ...policySource.matchAll(/require\("([^"]+)"\)/g),
    ].map((match) => match[1]);
    expect(dependencies).toEqual(["node:fs", "node:path"]);

    const wrapper = fs.readFileSync(
      path.join(repositoryRoot, "bin/6529"),
      "utf8"
    );
    expect(wrapper).not.toContain('exec "$REAL_PNPM" approve-builds');
    expect(wrapper).toContain("Build approvals require a reviewed change");

    for (const relativePath of [
      "README.md",
      "ops/docs/developer/pnpm-and-socket-firewall.md",
    ]) {
      expect(
        fs.readFileSync(path.join(repositoryRoot, relativePath), "utf8")
      ).not.toContain("6529 approve-builds");
    }
  });

  it("clears inherited package tokens from long-lived environments", () => {
    const codexEnvironment = fs.readFileSync(
      path.join(repositoryRoot, ".codex/environments/environment.toml"),
      "utf8"
    );
    const stagingScript = fs.readFileSync(
      path.join(repositoryRoot, "scripts/staging.sh"),
      "utf8"
    );
    const ec2StagingScript = fs.readFileSync(
      path.join(repositoryRoot, "dev-setup/run-staging-ec2-setup.sh"),
      "utf8"
    );

    expect(codexEnvironment).toContain("unset NODE_AUTH_TOKEN NPM_TOKEN");
    expect(stagingScript).toContain("unset NODE_AUTH_TOKEN NPM_TOKEN");
    expect(ec2StagingScript).toContain("unset NODE_AUTH_TOKEN NPM_TOKEN");
    expect(stagingScript).toContain("./bin/6529 ci");
    expect(ec2StagingScript).toContain("./bin/6529 ci");
  });
});
