import type { Locator, Page, WebSocketRoute } from "@playwright/test";
import type { ApiWave } from "../../generated/models/ApiWave";
import type { ApiUpdatePinnedWaveOrder } from "../../generated/models/ApiUpdatePinnedWaveOrder";
import type { ApiWaveOverviewPage } from "../../generated/models/ApiWaveOverviewPage";
import { expect } from "../testHelpers";
import { getSandboxApiOrigin } from "./localSandbox";

export const scrollWaveId = (index: number) =>
  `00000000-0000-4000-8000-${String(index + 7000).padStart(12, "0")}`;

export async function installWaveListScrollFixture(
  page: Page,
  baseURL?: string
) {
  const origin = getSandboxApiOrigin(baseURL);
  const response = await page.request.get(`${origin}/api/v2/waves`);
  expect(response.ok()).toBe(true);
  const template = ((await response.json()) as ApiWaveOverviewPage).data[0];
  if (!template) throw new Error("Missing sandbox wave fixture");
  const waves = Array.from({ length: 60 }, (_, index) => ({
    ...template,
    id: scrollWaveId(index),
    name: `Scroll wave ${index}`,
    last_drop_time: Date.now() - (index + 1) * 60000,
    context_profile_context: {
      ...template.context_profile_context,
      pinned: true,
      subscribed: true,
    },
  }));
  let savedPins = waves;
  const pinRequests: string[] = [];
  const reorderRequests: string[][] = [];
  const overviewWaves = () =>
    waves.map((wave) => ({
      ...wave,
      context_profile_context: {
        ...wave.context_profile_context,
        pinned: savedPins.some((pin) => pin.id === wave.id),
      },
    }));
  await page.route(
    /\/api\/waves\/00000000-0000-4000-8000-000000007\d{3}\/pins$/,
    async (route) => {
      const method = route.request().method();
      const id = new URL(route.request().url()).pathname.split("/").at(-2);
      const wave = waves.find((item) => item.id === id);
      if (!wave || !["POST", "DELETE"].includes(method))
        throw new Error("Unexpected pin request");
      pinRequests.push(method);
      if (method === "DELETE")
        savedPins = savedPins.filter((pin) => pin.id !== id);
      else if (!savedPins.some((pin) => pin.id === id))
        savedPins = [...savedPins, wave];
      await route.fulfill({ status: 204 });
    }
  );
  await page.route("**/api/v2/waves/pinned", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: savedPins });
      return;
    }
    const { previous_wave_ids, wave_ids } = route
      .request()
      .postDataJSON() as ApiUpdatePinnedWaveOrder;
    reorderRequests.push(wave_ids);
    expect(previous_wave_ids).toEqual(savedPins.map((wave) => wave.id));
    const byId = new Map(savedPins.map((wave) => [wave.id, wave]));
    savedPins = wave_ids.map((id) => {
      const wave = byId.get(id);
      if (!wave) throw new Error(`Unknown pinned wave ${id}`);
      return wave;
    });
    await route.fulfill({ json: { wave_ids } });
  });
  await page.route("**/api/v2/waves?**", (route) =>
    route.fulfill({ json: { data: overviewWaves(), page: 1, next: false } })
  );
  await page.route(/\/api\/v2\/waves\/(?:joined|all)(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        data: overviewWaves(),
        next_cursor: null,
        snapshot_expires_at: Date.now() + 900000,
      },
    })
  );
  const detailResponse = await page.request.get(
    `${origin}/api/waves/${template.id}`
  );
  expect(detailResponse.ok()).toBe(true);
  const detail = (await detailResponse.json()) as ApiWave;
  await page.route(
    /\/api\/waves\/00000000-0000-4000-8000-000000007\d{3}$/,
    (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-1);
      const wave = waves.find((item) => item.id === id);
      return route.fulfill({
        json: { ...detail, id, name: wave?.name, pinned: true },
      });
    }
  );
  await page.route("**/api/open-graph", (route) => route.fulfill({ json: {} }));
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(
    (url) => url.port === new URL(origin).port,
    (socket) => {
      sockets.push(socket);
      socket.onMessage((message) => {
        const frame = JSON.parse(String(message)) as { type?: string };
        if (frame.type === "AUTHENTICATE")
          socket.send(JSON.stringify({ type: "AUTHENTICATED", data: {} }));
      });
    }
  );
  return {
    pinRequests,
    reorderRequests,
    async incoming(index: number) {
      await expect.poll(() => sockets.length).toBeGreaterThan(0);
      for (const socket of sockets)
        socket.send(
          JSON.stringify({
            type: "DROP_UPDATE_REF",
            data: {
              update_type: "DROP_UPDATE",
              wave_id: scrollWaveId(index),
              drop_id: scrollWaveId(index + 100),
              serial_no: index + 100,
              author_id: "another-reader",
            },
          })
        );
    },
  };
}

export async function sidebarScrollMetrics(list: Locator, scrollTop?: number) {
  // Right after a load the list can render before its scroll container is
  // styled. Wait for the container before reading or scrolling it.
  await expect
    .poll(
      () =>
        list.evaluate((element) => {
          let container = element.parentElement;
          while (
            container &&
            !["auto", "scroll"].includes(getComputedStyle(container).overflowY)
          )
            container = container.parentElement;
          return container !== null;
        }),
      { message: "Missing wave list scroll container" }
    )
    .toBe(true);
  return list.evaluate((element, top) => {
    let container = element.parentElement;
    while (
      container &&
      !["auto", "scroll"].includes(getComputedStyle(container).overflowY)
    )
      container = container.parentElement;
    if (!container) throw new Error("Missing wave list scroll container");
    if (top !== undefined) container.scrollTop = top;
    return {
      top: container.scrollTop,
      width: getComputedStyle(container).scrollbarWidth,
      x: container.getBoundingClientRect().x + container.clientWidth / 2,
      y: container.getBoundingClientRect().y + container.clientHeight / 2,
      right: container.getBoundingClientRect().right,
      viewportTop: container.getBoundingClientRect().top,
      height: container.clientHeight,
      scrollHeight: container.scrollHeight,
    };
  }, scrollTop);
}
