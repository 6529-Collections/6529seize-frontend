import GoogleWorkspaceCard from "@/components/waves/GoogleWorkspaceCard";
import { t } from "@/i18n/messages";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

jest.mock("@/components/waves/OpenGraphPreview", () => ({
  LinkPreviewCardLayout: ({ children }: { readonly children: ReactNode }) =>
    children,
}));

it("retains each visible action in its localized name and preserves the document title", () => {
  const languages = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["es-ES"]);
  try {
    const href = "https://example.org/doc";
    const title = "Draft {product} — 変更";
    render(
      <GoogleWorkspaceCard
        href={href}
        data={{
          type: "google.docs",
          title,
          fileId: "example",
          links: {
            open: href,
            preview: "about:blank",
            exportPdf: "https://example.org/export",
          },
          availability: "public",
        }}
      />
    );
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    const locale = "es-ES";
    const product = "Google Docs";
    const download = t(locale, "waves.linkPreview.google.downloadPdf");
    expect(download).not.toBe("Download PDF");
    const pdf = screen.getByRole("link", {
      name: t(locale, "waves.linkPreview.google.pdfAction", {
        action: download,
        product,
      }),
    });
    expect(pdf).toHaveTextContent(download);
    expect(pdf).toHaveAttribute("target", "_blank");
    const button = screen.getByRole("button");
    const show = t(locale, "waves.linkPreview.google.viewLivePreview");
    expect(button).toHaveTextContent(show);
    expect(button).toHaveAccessibleName(
      t(locale, "waves.linkPreview.google.previewAction", {
        action: show,
        product,
      })
    );
    fireEvent.click(button);
    const hide = t(locale, "waves.linkPreview.google.hideLivePreview");
    expect(button).toHaveTextContent(hide);
    expect(button).toHaveAccessibleName(
      t(locale, "waves.linkPreview.google.previewAction", {
        action: hide,
        product,
      })
    );
    const preview = t(locale, "waves.linkPreview.google.livePreview", {
      product,
    });
    expect(screen.getByRole("region", { name: preview })).toContainElement(
      screen.getByTitle(preview)
    );
  } finally {
    languages.mockRestore();
  }
});
