import userEvent from "@testing-library/user-event";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getMessageLocale, loadLocaleMessages, t } from "@/i18n/messages";
import { CameraControls } from "@/components/profile-cms/three-d/CameraControls";
import CmsThreeDViewer from "@/components/profile-cms/CmsThreeDViewer";
import type { CmsThreeDViewerConfig } from "@/components/profile-cms/CmsThreeDTypes";

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

const mockWaitForRoom = jest.fn<Promise<void>, []>();
const mockMoveCamera = jest.fn();
jest.mock("@/components/profile-cms/three-d/runtime", () => ({
  createCmsThreeDRuntime: async () => {
    await mockWaitForRoom();
    return {
      cleanup: jest.fn(),
      moveCamera: mockMoveCamera,
      clickable: [],
    };
  },
}));

const roomConfig: CmsThreeDViewerConfig = {
  description: "A small room.",
  fallbackHref: "/punk6529/rooms/work-1/index.html",
  kind: "room",
  placements: [
    {
      asset: {
        alt: "Square artwork",
        height: 1200,
        id: "asset-room-work",
        url: "data:image/png;base64,iVBORw0KGgo=",
        width: 1200,
      },
      detailHref: "/punk6529/nfts/ethereum/contract/1/index.html",
      displayMode: "faithful",
      id: "placement-work",
      label: "Square artwork",
      size: [1.2, 1.2],
    },
  ],
  poster: {
    alt: "Room poster",
    height: 900,
    id: "poster",
    url: "data:image/png;base64,iVBORw0KGgo=",
    width: 1600,
  },
  preset: "wall",
  requiresActivation: true,
  title: "Simple room",
};

describe("CmsThreeDViewer", () => {
  const originalMatchMedia = globalThis.matchMedia;
  const originalRequestFullscreen = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "requestFullscreen"
  );

  afterEach(() => {
    globalThis.matchMedia = originalMatchMedia;
    if (originalRequestFullscreen) {
      Object.defineProperty(
        HTMLElement.prototype,
        "requestFullscreen",
        originalRequestFullscreen
      );
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
    }
  });

  it("renders a deferred room canvas with canonical artwork links", () => {
    mockMatchMedia(false);

    render(<CmsThreeDViewer config={roomConfig} />);

    expect(screen.getByTestId("cms-3d-canvas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enter room" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Square artwork" })
    ).toHaveAttribute("href", "/punk6529/nfts/ethereum/contract/1/index.html");
  });

  it("keeps covered canvases out of the tab order and enables keyboard pitch after activation", async () => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    render(<CmsThreeDViewer config={roomConfig} />);
    const canvas = screen.getByTestId("cms-3d-canvas");
    expect(canvas).toHaveAttribute("inert");
    expect(screen.queryByRole("button", { name: "Look up" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Enter room" }));
    const lookUp = await screen.findByRole("button", { name: "Look up" });
    expect(canvas).not.toHaveAttribute("inert");
    expect(canvas).toHaveFocus();
    expect(canvas).toHaveAttribute("tabindex", "0");
    expect(screen.queryByRole("button", { name: "Pan up" })).toBeNull();
    lookUp.focus();
    await user.keyboard("{Enter}");
    expect(mockMoveCamera).toHaveBeenLastCalledWith("lookUp");
    await user.click(screen.getByRole("button", { name: "Look down" }));
    expect(mockMoveCamera).toHaveBeenLastCalledWith("lookDown");
  });

  it("does not move focus when the room starts automatically", async () => {
    mockMatchMedia(false);
    render(
      <CmsThreeDViewer config={{ ...roomConfig, requiresActivation: false }} />
    );
    await screen.findByRole("button", { name: "Look up" });
    expect(screen.getByTestId("cms-3d-canvas")).not.toHaveFocus();
  });

  it("cancels the focus transfer if the visitor navigates away during loading", async () => {
    mockMatchMedia(false);
    let finish!: () => void;
    mockWaitForRoom.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    const user = userEvent.setup();
    render(<CmsThreeDViewer config={roomConfig} />);
    const enter = screen.getByRole("button", { name: "Enter room" });
    enter.focus();
    await user.keyboard("{Enter}");
    const link = screen.getByRole("link", { name: "Square artwork" });
    link.focus();
    expect(link).toHaveFocus();
    link.blur();
    await act(async () => {
      finish();
    });
    await screen.findByRole("button", { name: "Look up" });
    expect(screen.getByTestId("cms-3d-canvas")).not.toHaveFocus();
  });

  it.each(MESSAGE_LOCALES)(
    "names every camera button in the rendered language for %s",
    async (locale) => {
      await loadLocaleMessages(locale);
      render(
        <CameraControls kind="object" locale={locale} onMove={jest.fn()} />
      );
      for (const key of [
        "profileCms.interactive.lookLeft",
        "profileCms.interactive.lookRight",
        "profileCms.interactive.lookUp",
        "profileCms.interactive.lookDown",
        "profileCms.interactive.panLeft",
        "profileCms.interactive.panRight",
        "profileCms.interactive.panUp",
        "profileCms.interactive.panDown",
        "profileCms.art.zoomIn",
        "profileCms.art.zoomOut",
      ] as const) {
        const name = t(locale, key);
        const button = screen.getByRole("button", { name });
        expect(button).toHaveAttribute("title", name);
        expect(button).toHaveAttribute("lang", getMessageLocale(locale, key));
      }
    }
  );

  it("offers object orbit, pan and zoom as single clicks", async () => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    render(
      <CmsThreeDViewer
        config={{
          asset: { id: "model", alt: "Study", url: "model.glb" },
          description: "Object",
          kind: "object",
          requiresActivation: false,
          title: "Object study",
        }}
      />
    );
    for (const [label, action] of [
      ["Look right", "lookRight"],
      ["Pan left", "panLeft"],
      ["Zoom in", "zoomIn"],
      ["Zoom out", "zoomOut"],
    ] as const) {
      const button = await screen.findByRole("button", { name: label });
      await user.click(button);
      expect(mockMoveCamera).toHaveBeenLastCalledWith(action);
    }
    expect(screen.getByTestId("cms-3d-canvas")).not.toHaveAttribute("tabindex");
  });

  it("keeps the 3D viewer embedded until fullscreen is requested", () => {
    mockMatchMedia(false);

    render(<CmsThreeDViewer config={roomConfig} />);

    const viewer = screen.getByLabelText("Simple room");
    expect(viewer).toHaveAttribute("data-cms-3d-fullscreen", "false");
    expect(viewer).toHaveClass("tw-w-full");
    expect(viewer).not.toHaveClass("tw-w-screen");
    expect(screen.getByRole("button", { name: "Full screen" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });

  it("requests fullscreen on the viewer frame", () => {
    mockMatchMedia(false);
    const requestFullscreen = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      value: requestFullscreen,
    });

    render(<CmsThreeDViewer config={roomConfig} />);

    const viewer = screen.getByLabelText("Simple room");
    fireEvent.click(screen.getByRole("button", { name: "Full screen" }));

    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(requestFullscreen.mock.contexts[0]).toBe(viewer);
  });

  it("uses poster and 2D links on mobile", async () => {
    mockMatchMedia(true);

    render(<CmsThreeDViewer config={roomConfig} />);

    await waitFor(() =>
      expect(
        screen.getByText(
          "This mobile view uses the static poster and 2D links for a lighter, more reliable experience."
        )
      ).toBeInTheDocument()
    );
    expect(screen.queryByRole("button", { name: "Enter room" })).toBeNull();
    expect(screen.getByTestId("cms-3d-canvas")).toHaveAttribute("inert");
    expect(screen.queryByRole("button", { name: "Look left" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Open 2D fallback" })
    ).toHaveAttribute("href", "/punk6529/rooms/work-1/index.html");
  });

  it("surfaces room asset budget warnings", () => {
    mockMatchMedia(false);

    render(
      <CmsThreeDViewer
        config={{
          ...roomConfig,
          budgetBytes: 1,
          placements: [
            {
              ...roomConfig.placements[0],
              asset: {
                ...roomConfig.placements[0].asset,
                fileSizeBytes: 2,
              },
            },
          ],
        }}
      />
    );

    expect(
      screen.getByText(
        "This 3D asset is above the declared performance budget, so loading may be slow."
      )
    ).toBeInTheDocument();
  });
});

function mockMatchMedia(isMobile: boolean): void {
  globalThis.matchMedia = jest.fn((query: string) => ({
    addEventListener: jest.fn(),
    matches: query === "(max-width: 767px)" ? isMobile : false,
    media: query,
    removeEventListener: jest.fn(),
  })) as typeof globalThis.matchMedia;
}
