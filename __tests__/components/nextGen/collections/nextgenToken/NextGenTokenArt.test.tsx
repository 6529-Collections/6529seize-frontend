import { t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import NextGenTokenArt from "@/components/nextGen/collections/nextgenToken/NextGenTokenArt";

jest.mock(
  "@/components/nextGen/collections/nextgenToken/NextGenTokenImage",
  () => ({
    NextGenTokenImage: ({ onClick }: any) => (
      <img data-testid="token-image" onClick={onClick} />
    ),
    get16KUrl: jest.fn((id: number) => `https://test/16k/${id}`),
    get8KUrl: jest.fn((id: number) => `https://test/8k/${id}`),
  })
);

jest.mock(
  "@/components/nextGen/collections/nextgenToken/NextGenZoomableImage",
  () => ({
    __esModule: true,
    default: (props: any) => {
      const React = require("react");
      React.useEffect(() => {
        props.onImageLoaded();
      }, []);
      return <img data-testid="zoom" />;
    },
  })
);

jest.mock(
  "@/components/nextGen/collections/nextgenToken/Lightbulb",
  () => (props: any) => (
    <span data-testid={`light-${props.mode}`} onClick={props.onClick} />
  )
);

jest.mock(
  "@/components/nextGen/collections/nextgenToken/NextGenTokenDownload",
  () => ({
    NextGenTokenDownloadDropdownItem: (props: any) => (
      <div data-testid={`download-${props.resolution}`} />
    ),
    Resolution: {
      "0.5K": "0.5K",
      Thumbnail: "Thumbnail",
      "2K": "2K",
      "16K": "16K",
    },
  })
);

jest.mock("@/hooks/isMobileDevice", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));
jest.mock("@/hooks/isMobileScreen", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: (props: any) => (
    <svg data-testid={props.icon.iconName} onClick={props.onClick} />
  ),
}));

const token = {
  id: 7,
  image_url: "https://test/img",
  animation_url: "https://test/anim",
} as any;
const collection = {} as any;

function renderComponent() {
  return render(<NextGenTokenArt token={token} collection={collection} />);
}

describe("NextGenTokenArt", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(["blackbox", "lightbox"])(
    "enables the %s only when the first click can open it",
    async (view) => {
      const tree = (
        <NextGenTokenArt
          token={{ ...token, name: "Pebble" }}
          collection={collection}
        />
      );
      const container = document.createElement("div");
      container.innerHTML = renderToString(tree);
      document.body.appendChild(container);
      const trigger = () =>
        screen.getByRole("button", { name: `Open ${view}` });
      const original = Object.getOwnPropertyDescriptor(
        HTMLDialogElement.prototype,
        "showModal"
      );
      Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = true;
        },
      });
      try {
        expect(trigger()).toBeDisabled();
        const user = userEvent.setup();
        render(tree, { container, hydrate: true });
        expect(trigger()).toBeEnabled();
        await user.click(trigger());
        const dialog = screen.getByRole("dialog", { name: `Pebble ${view}` });
        expect(dialog).toHaveAttribute("open");
        expect(dialog).toHaveAttribute("aria-modal", "true");
        await user.keyboard("{Escape}");
        expect(dialog).not.toBeInTheDocument();
        expect(trigger()).toHaveFocus();
      } finally {
        if (original) {
          Object.defineProperty(
            HTMLDialogElement.prototype,
            "showModal",
            original
          );
        } else {
          Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
        }
        container.remove();
      }
    }
  );

  it("announces image controls in the preferred language", async () => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["es-ES"]);
    try {
      renderComponent();
      const name = t("es-ES", "nextgenGallery.token.openImageNewTab");
      expect(name).not.toBe("Open token image in new tab");
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
      await userEvent.click(screen.getByText("16K"));
      expect(
        screen.getByRole("button", {
          name: t("es-ES", "profileCms.art.zoomIn"),
        })
      ).toBeInTheDocument();
    } finally {
      languages.mockRestore();
    }
  });

  it("announces a localized fullscreen failure without exposing browser details and clears it on retry", async () => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["fr-FR"]);
    const request = jest
      .fn()
      .mockRejectedValueOnce(new Error("internal browser details"))
      .mockResolvedValueOnce(undefined);
    try {
      renderComponent();
      const image = screen.getByTestId("token-image");
      const panel = image.parentElement;
      if (!panel) throw new Error("Missing artwork panel");
      Object.defineProperty(panel, "requestFullscreen", {
        value: request,
        configurable: true,
      });
      const toggle = screen.getByRole("button", {
        name: t("fr-FR", "nextgenGallery.token.toggleFullscreen"),
      });
      await userEvent.click(toggle);
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(
        t("fr-FR", "nextgenGallery.collection.fullscreenError")
      );
      expect(alert).not.toHaveTextContent("internal browser details");
      await userEvent.click(toggle);
      expect(request).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("alert")).toBeNull();
    } finally {
      languages.mockRestore();
    }
  });

  it("opens image link by default", async () => {
    const open = jest.fn();
    const orig = window.open;
    // @ts-ignore
    window.open = open;
    renderComponent();
    await userEvent.click(screen.getByTestId("arrow-up-right-from-square"));
    expect(open).toHaveBeenCalledWith(
      "https://test/img",
      "_blank",
      "noopener,noreferrer"
    );
    window.open = orig;
  });

  it("opens high res link and adjusts zoom", async () => {
    const open = jest.fn();
    // @ts-ignore
    window.open = open;
    renderComponent();
    await userEvent.click(screen.getByText("16K"));
    await screen.findByTestId("zoom");
    await userEvent.click(screen.getByTestId("arrow-up-right-from-square"));
    expect(open).toHaveBeenCalledWith(
      "https://test/16k/7",
      "_blank",
      "noopener,noreferrer"
    );
    window.open = undefined as any;
  });

  it("opens animation link when live mode selected", async () => {
    const open = jest.fn();
    // @ts-ignore
    window.open = open;
    renderComponent();
    await userEvent.click(screen.getByTestId("circle-play"));
    await userEvent.click(screen.getByTestId("arrow-up-right-from-square"));
    expect(open).toHaveBeenCalledWith(
      "https://test/anim",
      "_blank",
      "noopener,noreferrer"
    );
    window.open = undefined as any;
  });

  it("does not open a token link with a script scheme", async () => {
    const open = jest.fn();
    // @ts-ignore
    window.open = open;
    render(
      <NextGenTokenArt
        token={{ id: 7, image_url: "javascript:alert(1)" } as any}
        collection={collection}
      />
    );
    await userEvent.click(screen.getByTestId("arrow-up-right-from-square"));
    expect(open).not.toHaveBeenCalled();
    window.open = undefined as any;
  });

  it("keeps the download labels on the web", async () => {
    renderComponent();

    await userEvent.click(
      screen.getByRole("button", { name: "Download token image" })
    );
    expect(
      screen.getByRole("list", { name: "Download token image options" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save or share" })
    ).not.toBeInTheDocument();
  });
});
