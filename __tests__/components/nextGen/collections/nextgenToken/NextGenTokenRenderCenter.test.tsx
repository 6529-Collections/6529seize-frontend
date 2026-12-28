import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { t } from "@/i18n/messages";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NextGenTokenRenderCenter from "@/components/nextGen/collections/nextgenToken/NextGenTokenRenderCenter";

jest.mock(
  "@/components/nextGen/collections/nextgenToken/NextGenTokenDownload",
  () => ({
    __esModule: true,
    default: () => <div data-testid="download" />,
    Resolution: {
      "1K": "1K",
      "2K": "2K",
      "4K": "4K",
      "8K": "8K",
      "16K": "16K",
      "0.5K": "0.5K",
      Thumbnail: "Thumbnail",
    },
  })
);

jest.mock("@/helpers/AllowlistToolHelpers", () => ({
  getRandomObjectId: () => "id",
}));

jest.mock("@/helpers/Helpers", () => ({
  numberWithCommas: (n: number) => n.toString(),
}));

const token = { id: 42 } as any;

function setup() {
  return render(<NextGenTokenRenderCenter token={token} />);
}

describe("NextGenTokenRenderCenter", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([...MESSAGE_LOCALES])(
    "keeps generator values separate from %s option names",
    (locale) => {
      render(
        <RouteLanguageContext.Provider value={locale}>
          <NextGenTokenRenderCenter token={token} />
        </RouteLanguageContext.Provider>
      );
      const options = screen.getAllByRole("option");
      expect(options.map((option) => option.getAttribute("value"))).toEqual([
        "Animated",
        "Static",
        "Final",
        "OG",
      ]);
      expect(options.map((option) => option.textContent)).toEqual([
        t(locale, "nextgenGallery.customRender.animated"),
        t(locale, "nextgenGallery.customRender.static"),
        t(locale, "nextgenGallery.customRender.finalScript"),
        t(locale, "nextgenGallery.customRender.originalScript"),
      ]);
    }
  );

  it("opens generator with default options", async () => {
    const open = jest.spyOn(window, "open").mockReturnValue(null);
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Open Render" }));
    expect(open).toHaveBeenCalledWith(
      "https://generator.6529.io/mainnet/html/42",
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("passes selected options to generator url", async () => {
    const open = jest.spyOn(window, "open").mockReturnValue(null);
    setup();
    await userEvent.selectOptions(
      screen.getByLabelText(/Render Type/i),
      "Static"
    );
    await userEvent.selectOptions(
      screen.getByLabelText(/Script Version/i),
      "OG"
    );
    const input = screen.getByRole("spinbutton", {
      name: "Height (screen size)",
    });
    expect(input).toHaveAttribute("placeholder", "enter height");
    expect(input).toHaveAttribute(
      "aria-description",
      "Custom render height in pixels"
    );
    await userEvent.type(input, "400");
    expect(input).toHaveAccessibleName("Height (400 px)");
    await userEvent.click(screen.getByRole("button", { name: "Open Render" }));
    expect(open).toHaveBeenCalledWith(
      "https://generator.6529.io/mainnet/html/42?render_static=true&render_og=true&height=400",
      "_blank",
      "noopener,noreferrer"
    );
  });
});
