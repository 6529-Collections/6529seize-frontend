import IdentityMoveNotice from "@/components/identity-move/IdentityMoveNotice";
import {
  IdentityMoveRenderTimeProvider,
  useChainIdentityActive,
  useIdentityEditingPaused,
  useIdentityMovePhase,
  useRatingPaused,
} from "@/hooks/useIdentityMovePhase";
import {
  setIdentityFreezeAt,
  setIdentitySwitchOnAt,
} from "@/__tests__/helpers/identityFreeze";
import { act } from "@testing-library/react";
import { lazy, Suspense, type ReactNode } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        NEXT_PUBLIC_IDENTITY_FREEZE_AT: (
          globalThis as { __identityFreezeAt?: string }
        ).__identityFreezeAt,
        NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: (
          globalThis as { __identitySwitchOnAt?: string }
        ).__identitySwitchOnAt,
        // Production turns the chain flows on, so the gates differ after the
        // switch-on as well as at the freeze.
        NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
        NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test",
      };
    },
  };
});

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
const FREEZE = Date.UTC(2026, 10, 29, 0, 0, 0);
const SWITCH_ON = Date.UTC(2026, 10, 30, 0, 0, 0);
const LATER_SWITCH_ON = Date.UTC(2026, 11, 1, 0, 0, 0);
// The read-only browser tests pin the browser's clock to a mint day in October.
const PINNED_TEST_DAY = Date.UTC(2026, 9, 30, 0, 1, 0);

function Probe() {
  const phase = useIdentityMovePhase();
  const editingPaused = useIdentityEditingPaused();
  const chainActive = useChainIdentityActive();
  const ratingPaused = useRatingPaused();
  return (
    <div>
      <output data-testid="gates">
        {`${phase} editing-paused=${editingPaused} chain-active=${chainActive} rating-paused=${ratingPaused}`}
      </output>
      <IdentityMoveNotice />
    </div>
  );
}

const tree = (renderedAtMs: number) => (
  <IdentityMoveRenderTimeProvider renderedAtMs={renderedAtMs}>
    <Probe />
  </IdentityMoveRenderTimeProvider>
);

// What the page shows when the server and the browser agree on the time.
function textAt(nowMs: number): string | null {
  const container = document.createElement("div");
  const now = jest.spyOn(Date, "now").mockReturnValue(nowMs);
  let root: Root | undefined;
  try {
    act(() => {
      root = createRoot(container);
      root.render(tree(nowMs));
    });
    return container.textContent;
  } finally {
    act(() => root?.unmount());
    now.mockRestore();
  }
}

/**
 * Renders the tree on the "server" at serverMs, hydrates it in the "browser"
 * at clientMs, and returns what React reported and what the page shows.
 * `then` runs after hydration, before the page is unmounted.
 */
async function hydrateAcrossClocks(
  serverMs: number,
  clientMs: number,
  {
    serverTree = tree(serverMs),
    clientTree = serverTree,
    then,
  }: {
    readonly serverTree?: ReactNode;
    readonly clientTree?: ReactNode;
    readonly then?: (container: HTMLElement, root: Root) => Promise<void>;
  } = {}
) {
  const now = jest.spyOn(Date, "now").mockReturnValue(serverMs);
  const html = renderToString(serverTree);
  now.mockReturnValue(clientMs);

  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  const serverText = container.textContent;
  const recoverable: unknown[] = [];
  const consoleError = jest
    .spyOn(console, "error")
    .mockImplementation(() => {});
  let root: Root | undefined;
  try {
    await act(async () => {
      root = hydrateRoot(container, clientTree, {
        onRecoverableError: (error) => recoverable.push(error),
      });
    });
    if (then && root) {
      await then(container, root);
    }
    return {
      serverText,
      clientText: container.textContent,
      recoverable,
      consoleErrors: consoleError.mock.calls,
    };
  } finally {
    await act(async () => root?.unmount());
    container.remove();
    consoleError.mockRestore();
    now.mockRestore();
  }
}

afterEach(() => {
  setIdentityFreezeAt(undefined);
  setIdentitySwitchOnAt(undefined);
  jest.restoreAllMocks();
});

describe.each([
  {
    schedule: "the freeze plus 24 hours",
    switchOnAt: undefined,
    boundaries: [
      { name: "the freeze", at: FREEZE },
      { name: "the switch-on", at: SWITCH_ON },
    ],
  },
  {
    schedule: "a later configured switch-on",
    switchOnAt: "2026-12-01T00:00:00Z",
    boundaries: [
      { name: "the freeze", at: FREEZE },
      { name: "the switch-on", at: LATER_SWITCH_ON },
    ],
  },
])("with $schedule", ({ switchOnAt, boundaries }) => {
  beforeEach(() => {
    setIdentityFreezeAt("2026-11-29T00:00:00Z");
    setIdentitySwitchOnAt(switchOnAt);
  });

  const cases = boundaries.flatMap(({ name, at }) => [
    {
      name,
      side: "server before, browser after",
      server: at - 5 * SECOND,
      client: at + 5 * SECOND,
    },
    {
      name,
      side: "server after, browser before",
      server: at + 5 * SECOND,
      client: at - 5 * SECOND,
    },
    {
      name,
      side: "browser a day ahead",
      server: at - SECOND,
      client: at + DAY,
    },
    { name, side: "browser a day behind", server: at, client: at - DAY },
  ]);

  it.each(cases)(
    "hydrates across $name ($side) with the server's text, then follows the browser",
    async ({ server, client }) => {
      const expectedServer = textAt(server);
      const expectedClient = textAt(client);
      // The two clocks really are in different phases.
      expect(expectedClient).not.toBe(expectedServer);

      const result = await hydrateAcrossClocks(server, client);

      expect(result.serverText).toBe(expectedServer);
      expect(result.recoverable).toEqual([]);
      expect(result.consoleErrors).toEqual([]);
      expect(result.clientText).toBe(expectedClient);
    }
  );

  it("hydrates a page served after the freeze in a browser pinned to the October test day", async () => {
    const result = await hydrateAcrossClocks(
      FREEZE + 3 * 60 * 60 * SECOND,
      PINNED_TEST_DAY
    );

    expect(result.recoverable).toEqual([]);
    expect(result.consoleErrors).toEqual([]);
    expect(result.serverText).toContain("editing-paused=true");
    expect(result.clientText).toContain("notice editing-paused=false");
  });
});

describe("parts of the page that render after the first hydration", () => {
  // The server renders after the freeze; the browser's clock is before it.
  const SERVER = FREEZE + 5 * SECOND;
  const CLIENT = FREEZE - 5 * SECOND;
  const gates = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('[data-testid="gates"]')).map(
      (element) => element.textContent
    );

  beforeEach(() => {
    setIdentityFreezeAt("2026-11-29T00:00:00Z");
  });

  it("hydrates a part that loads late with the server's phase, after the rest moved to the browser's clock", async () => {
    let release: () => void = () => {};
    const loaded = new Promise<{ default: typeof Probe }>((resolve) => {
      release = () => resolve({ default: Probe });
    });
    const LateProbe = lazy(() => loaded);
    const page = (late: ReactNode) => (
      <IdentityMoveRenderTimeProvider renderedAtMs={SERVER}>
        <Probe />
        <Suspense fallback={null}>{late}</Suspense>
      </IdentityMoveRenderTimeProvider>
    );
    const seen: (string | null)[][] = [];

    const result = await hydrateAcrossClocks(SERVER, CLIENT, {
      serverTree: page(<Probe />),
      clientTree: page(<LateProbe />),
      then: async (container) => {
        seen.push(gates(container));
        await act(async () => {
          release();
          await loaded;
        });
        seen.push(gates(container));
      },
    });

    expect(result.recoverable).toEqual([]);
    expect(result.consoleErrors).toEqual([]);
    // First the rest of the page follows the browser while the late part
    // still shows the server's HTML; then the late part hydrates and follows.
    expect(seen[0]?.[0]).toContain("notice editing-paused=false");
    expect(seen[0]?.[1]).toContain("frozen editing-paused=true");
    expect(seen[1]).toEqual([seen[0]?.[0], seen[0]?.[0]]);
  });

  it("shows the browser's phase at once in a part mounted after hydration", async () => {
    let mounted: (string | null)[] = [];

    const result = await hydrateAcrossClocks(SERVER, CLIENT, {
      then: async (container, root) => {
        act(() => {
          root.render(
            <IdentityMoveRenderTimeProvider renderedAtMs={SERVER}>
              <Probe />
              <Probe />
            </IdentityMoveRenderTimeProvider>
          );
        });
        mounted = gates(container);
      },
    });

    expect(result.recoverable).toEqual([]);
    expect(result.consoleErrors).toEqual([]);
    expect(mounted).toHaveLength(2);
    expect(mounted[1]).toContain("notice editing-paused=false");
    expect(mounted[1]).toBe(mounted[0]);
  });

  it("hydrates without the provider when both clocks agree", async () => {
    const result = await hydrateAcrossClocks(SERVER, SERVER, {
      serverTree: <Probe />,
    });

    expect(result.recoverable).toEqual([]);
    expect(result.consoleErrors).toEqual([]);
    expect(result.clientText).toBe(result.serverText);
    expect(result.clientText).toContain("frozen editing-paused=true");
  });
});
