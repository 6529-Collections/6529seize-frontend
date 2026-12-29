/** @jest-environment node */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const serverPath = path.join(
  process.cwd(),
  "tests/support/composerSandboxServer.cjs"
);

function loadSandbox(apiOnly?: string, env: Record<string, string> = {}) {
  const child = { on: jest.fn(), kill: jest.fn(), killed: false };
  const spawn = jest.fn(() => child);
  const spawnSync = jest.fn(() => ({ status: 0 }));
  const server = {
    on: jest.fn(),
    close: jest.fn((done: () => void) => done()),
    listen: jest.fn((_port: number, _host: string, ready: () => void) =>
      ready()
    ),
  };
  const dependencies: Record<string, unknown> = {
    http: { createServer: jest.fn(() => server) },
    path,
    child_process: { spawn, spawnSync },
    dotenv: { config: jest.fn() },
    "./e2ee/e2eeSandboxApi.cjs": {
      createE2eeSandboxApi: jest.fn(() => ({})),
    },
    "./competitionRuleDefaults.json": JSON.parse(
      fs.readFileSync(
        path.join(path.dirname(serverPath), "competitionRuleDefaults.json"),
        "utf8"
      )
    ),
    "./composerSandboxConstants.json": JSON.parse(
      fs.readFileSync(
        path.join(path.dirname(serverPath), "composerSandboxConstants.json"),
        "utf8"
      )
    ),
    "./identityPageFixture.json": JSON.parse(
      fs.readFileSync(
        path.join(path.dirname(serverPath), "identityPageFixture.json"),
        "utf8"
      )
    ),
  };
  const requireFixture = Object.assign(
    (name: string) => {
      if (!(name in dependencies))
        throw new Error("Unexpected sandbox dependency");
      return dependencies[name];
    },
    { resolve: jest.fn(() => "/fixture/next") }
  );
  const context = {
    readFixture: (_pathname: string): unknown => undefined,
    readPublicRuntime: (): Record<string, unknown> => ({}),
    readApi: (
      _pathname: string,
      _res: unknown,
      _method?: string,
      _headers?: Record<string, string>
    ): Promise<void> => Promise.resolve(),
    mutateChat: (_edit: boolean, _res: unknown): unknown => undefined,
    Date,
    require: requireFixture,
    __dirname: path.dirname(serverPath),
    Buffer,
    structuredClone: (value: unknown) => JSON.parse(JSON.stringify(value)),
    URL,
    console: { log: jest.fn(), error: jest.fn() },
    process: {
      env: {
        PORT: "3295",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4295",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_ONLY: apiOnly,
        ...env,
      },
      execPath: process.execPath,
      on: jest.fn(),
      exit: jest.fn(),
    },
  };
  vm.runInNewContext(
    fs.readFileSync(serverPath, "utf8") +
      "\nglobalThis.readFixture = (pathname) => mockApiPatternReadRoutes.find((route) => route.pattern.test(pathname))?.response(pathname);" +
      "\nglobalThis.readPublicRuntime = buildPublicRuntime;" +
      '\nglobalThis.readApi = (pathname, res, method = "GET", headers = {}) => handleRequest({ method, url: pathname, headers }, res);' +
      '\nglobalThis.mutateChat = (edit, res) => edit ? handleAllowedChatDropEditPost("POST", `/api/drops/${SANDBOX_SUBMITTED_CHAT_DROP_ID}`, "allowed-sandbox-mutation", res) : handleAllowedChatDropPost("POST", "/api/drops", {parts: [{content: SANDBOX_CHAT_DROP_CONTENT}]}, "allowed-sandbox-mutation", res);',
    context
  );
  return {
    server,
    spawn,
    spawnSync,
    readFixture: context.readFixture,
    readPublicRuntime: context.readPublicRuntime,
    readApi: context.readApi,
    mutateChat: context.mutateChat,
  };
}

describe("composer sandbox API-only mode", () => {
  it("binds only loopback and does not build or start Next when explicitly enabled", () => {
    const result = loadSandbox("1");
    expect(result.server.listen).toHaveBeenCalledWith(
      4295,
      "127.0.0.1",
      expect.any(Function)
    );
    expect(result.spawnSync).not.toHaveBeenCalled();
    expect(result.spawn).not.toHaveBeenCalled();
  });

  it.each([undefined, "0"])(
    "preserves the existing dev server mode for %s",
    (mode) => {
      const result = loadSandbox(mode);
      expect(result.server.listen).toHaveBeenCalledWith(
        4295,
        "127.0.0.1",
        expect.any(Function)
      );
      expect(result.spawnSync).toHaveBeenCalledTimes(1);
      expect(result.spawn).toHaveBeenCalledWith(
        process.execPath,
        ["/fixture/next", "dev", "-p", "3295", "-H", "localhost"],
        expect.objectContaining({ stdio: "inherit" })
      );
    }
  );

  it("retains the encrypted sandbox runtime flag without the retired competition flag", () => {
    const result = loadSandbox("1", { PLAYWRIGHT_E2EE_SANDBOX: "1" });
    const runtime = result.readPublicRuntime();
    expect(runtime["NEXT_PUBLIC_E2EE_DM_ENABLED"]).toBe("true");
    expect(runtime).not.toHaveProperty("NEXT_PUBLIC_FEATURE_MULTI_COMPETITION");
    expect(result.spawn).not.toHaveBeenCalled();
    expect(loadSandbox("1").readPublicRuntime()).not.toHaveProperty(
      "NEXT_PUBLIC_E2EE_DM_ENABLED"
    );
  });
});

it("returns explicit unmanaged invitation state for ordinary sandbox drops", () => {
  const { readFixture } = loadSandbox("1");
  expect(readFixture("/api/drops/ordinary-artwork/collaborations")).toEqual({
    managed: false,
    closed: false,
    artwork_hash: "",
    terms_version: "",
    acceptance_copy: "",
    terms: null,
    collaborators: [],
    invitations: [],
  });
  expect(
    readFixture(
      "/api/drops/ordinary-artwork/collaborations/invitation/response"
    )
  ).toBeUndefined();
});

it.each([
  { query: "page=2&page_size=50", count: 100, length: 50 },
  {
    query: "page=1&page_size=50&group_id=sandbox-group",
    count: 25,
    length: 25,
  },
])(
  "keeps Network and group member scopes separate ($query)",
  async ({ query, count, length }) => {
    const { readApi } = loadSandbox("1");
    const res = { writeHead: jest.fn(), end: jest.fn() };
    await readApi(`/api/community-members/top?${query}`, res);
    const page = JSON.parse(res.end.mock.calls[0][0]);
    expect(page.count).toBe(count);
    expect(page.data).toHaveLength(length);
  }
);

it.each([
  { search: "sandbox", handles: ["sandbox-recipient"] },
  { search: "sa", handles: [] },
])(
  "answers the identity search for the DM recipient ($search)",
  async ({ search, handles }) => {
    const { readApi } = loadSandbox("1");
    const res = { writeHead: jest.fn(), end: jest.fn() };
    await readApi(`/api/identities?search=${search}&limit=10`, res);
    const identities = JSON.parse(res.end.mock.calls[0][0]) as {
      handle: string;
      primary_wallet: string;
    }[];
    expect(identities.map((identity) => identity.handle)).toEqual(handles);
    for (const identity of identities) {
      expect(identity.primary_wallet).toMatch(/^0x[0-9a-fA-F]{40}$/);
    }
  }
);

it("returns the requested Network profile without a default-profile redirect", () => {
  const { readFixture } = loadSandbox("1");
  expect(readFixture("/api/identities/collector-63")).toMatchObject({
    id: "00000000-0000-4000-8000-000000001063",
    query: "collector-63",
    handle: "collector-63",
    normalised_handle: "collector-63",
    primary_wallet: `0x${(63).toString(16).padStart(40, "0")}`,
  });
  expect(readFixture("/api/identities/collector-63/subscriptions")).toEqual({
    actions: [],
  });
  expect(readFixture("/api//identities/collector-63/subscriptions")).toEqual({
    actions: [],
  });
});

it("returns a terminal NIC activity page without forcing contract retries", async () => {
  const { readApi } = loadSandbox("1");
  const res = { writeHead: jest.fn(), end: jest.fn() };
  await readApi(
    "/api/profile-logs?activity_scope=NIC&profile=playwright&page=1&page_size=10",
    res
  );
  expect(res.writeHead).toHaveBeenCalledWith(
    200,
    expect.objectContaining({
      "Access-Control-Allow-Origin": "http://localhost:3295",
      "Access-Control-Allow-Credentials": "true",
      "Content-Type": "application/json; charset=utf-8",
    })
  );
  expect(JSON.parse(res.end.mock.calls[0][0])).toEqual({
    data: [],
    count: 0,
    page: 1,
    next: false,
    next_cursor: null,
  });
});

it("counts shared and standalone previews separately from browser and member reads", async () => {
  const { readApi } = loadSandbox("1");
  const res = { writeHead: jest.fn(), end: jest.fn() };
  const feed = "/api/v2/waves/00000000-0000-4000-8000-000000000529/drops";
  const previewReads = async () => {
    res.end.mockClear();
    await readApi("/__composer-sandbox/public-preview", res);
    return JSON.parse(res.end.mock.calls[0][0]).reads;
  };

  await readApi(`${feed}?limit=51`, res, "GET", { "sec-fetch-dest": "empty" });
  await readApi(`${feed}?limit=51`, res, "GET", { authorization: "fixture" });
  expect(await previewReads()).toBe(0);

  await readApi(`${feed}?limit=51`, res);
  expect(await previewReads()).toBe(1);
  await readApi(`${feed}?limit=11`, res);
  expect(await previewReads()).toBe(2);
  await readApi("/__composer-sandbox/reset", res, "POST");
  expect(await previewReads()).toBe(0);
});

it("seeds shared-link history consistently and clears it between scenarios", async () => {
  const { readApi } = loadSandbox("1");
  const res = { writeHead: jest.fn(), end: jest.fn() };
  const feedPath =
    "/api/v2/waves/00000000-0000-4000-8000-000000000529/drops?limit=51";
  await readApi("/__composer-sandbox/shared-posts", res, "POST");
  res.end.mockClear();
  await readApi(feedPath, res);
  const feed = JSON.parse(res.end.mock.calls[0][0]);
  expect(feed.drops).toHaveLength(51);
  expect(feed.drops[0]).toMatchObject({
    serial_no: 151,
    content: "Shared link fixture post 151",
  });
  expect(feed.drops.at(-1)).toMatchObject({ serial_no: 101 });
  expect(feed.drops[0].created_at - feed.drops[1].created_at).toBe(60000);

  await readApi(
    "/__composer-sandbox/shared-posts?spacingMs=3600000",
    res,
    "POST"
  );
  res.end.mockClear();
  await readApi(feedPath, res);
  const hourly = JSON.parse(res.end.mock.calls[0][0]);
  expect(hourly.drops[0].created_at - hourly.drops[1].created_at).toBe(3600000);

  await readApi("/__composer-sandbox/reset", res, "POST");
  res.end.mockClear();
  await readApi(feedPath, res);
  const resetFeed = JSON.parse(res.end.mock.calls[0][0]);
  expect(resetFeed.drops).toHaveLength(1);
  expect(resetFeed.drops[0]).toMatchObject({ serial_no: 1 });
});

it("keeps newly submitted and edited sandbox drops inside the live edit window", () => {
  const { mutateChat } = loadSandbox("1");
  const res = { writeHead: jest.fn(), end: jest.fn() };
  const createdAt = 1_799_222_400_000;
  const now = jest.spyOn(Date, "now").mockReturnValue(createdAt);
  try {
    expect(mutateChat(false, res)).toBe(true);
    const submitted = JSON.parse(res.end.mock.calls[0][0]);
    expect(submitted.created_at).toBe(createdAt);
    expect(submitted.updated_at).toBeNull();

    now.mockReturnValue(createdAt + 60_000);
    expect(mutateChat(true, res)).toBe(true);
    const edited = JSON.parse(res.end.mock.calls[1][0]);
    expect(edited.created_at).toBe(createdAt);
    expect(edited.updated_at).toBe(createdAt + 60_000);
  } finally {
    now.mockRestore();
  }
});
