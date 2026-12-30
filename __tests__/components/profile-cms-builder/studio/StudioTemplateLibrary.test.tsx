import { fireEvent, render, screen } from "@testing-library/react";

import StudioTemplateLibrary from "@/components/profile-cms-builder/studio/StudioTemplateLibrary";
import { loadLocaleMessages, t } from "@/i18n/messages";
import * as templates from "@/lib/profile-cms/studio/templates";

jest.mock("@/components/profile-cms/CmsSiteRenderer", () => ({
  __esModule: true,
  default: function TemplateRenderer() {
    return <div data-testid="template-renderer" />;
  },
}));

afterEach(() => jest.restoreAllMocks());

it.each(["x", "", "_invalid", "x".repeat(65)])(
  "does not instantiate thumbnails or expose use actions for an invalid handle: %s",
  (handle) => {
    const instantiate = jest.spyOn(templates, "instantiateCmsStudioTemplate");
    const onUse = jest.fn();
    render(
      <StudioTemplateLibrary handle={handle} locale="en-US" onUse={onUse} />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("2–64 characters");
    expect(screen.queryByTestId("template-renderer")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Use this template/ })
    ).not.toBeInTheDocument();
    expect(instantiate).not.toHaveBeenCalled();
    expect(onUse).not.toHaveBeenCalled();
  }
);

it("gives all use actions a unique accessible name and supports a two-character handle", () => {
  const onUse = jest.fn();
  render(<StudioTemplateLibrary handle="ab" locale="en-US" onUse={onUse} />);
  const buttons = screen.getAllByRole("button", {
    name: /^Use this template:/,
  });
  expect(buttons).toHaveLength(6);
  expect(
    new Set(buttons.map((button) => button.getAttribute("aria-label"))).size
  ).toBe(6);
  fireEvent.click(
    screen.getByRole("button", { name: "Use this template: Personal" })
  );
  expect(onUse).toHaveBeenCalledWith(
    expect.objectContaining({
      profile: expect.objectContaining({ handle: "ab" }),
    })
  );
});

it("uses the selected full preview and safely exits when its handle becomes invalid", () => {
  const onUse = jest.fn();
  const instantiate = jest.spyOn(templates, "instantiateCmsStudioTemplate");
  const view = render(
    <StudioTemplateLibrary handle="example" locale="en-US" onUse={onUse} />
  );
  fireEvent.click(screen.getByRole("button", { name: "Preview Artist" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Use this template: Artist" })
  );
  expect(onUse.mock.calls[0]?.[0].payload.pages).toHaveLength(17);
  instantiate.mockClear();
  view.rerender(
    <StudioTemplateLibrary handle="x" locale="en-US" onUse={onUse} />
  );
  expect(screen.getByRole("alert")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Use this template: Artist" })
  ).not.toBeInTheDocument();
  expect(instantiate).not.toHaveBeenCalled();
});

it("localizes picker and preview labels while preserving template blocks", async () => {
  await loadLocaleMessages("de-DE");
  const name = t("de-DE", "profileCms.builder.templateName.artist");
  expect(name).not.toBe("Artist");
  const preview = t("de-DE", "profileCms.studio.previewTemplate", { name });
  const use = t("de-DE", "profileCms.studio.useTemplateNamed", { name });
  const onUse = jest.fn();
  render(
    <StudioTemplateLibrary handle="example" locale="de-DE" onUse={onUse} />
  );
  expect(screen.getByRole("heading", { name })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: use })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: preview }));
  expect(screen.getByText(name)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: use }));
  const original = templates.instantiateCmsStudioTemplate(
    "artist-v2",
    "example"
  );
  expect(onUse).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({
        pages: original.payload.pages.map(({ blocks }) =>
          expect.objectContaining({ blocks })
        ),
      }),
    })
  );
});
