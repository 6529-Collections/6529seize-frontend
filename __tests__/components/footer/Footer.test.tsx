import Footer from "@/components/footer/Footer";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";
import { AboutSection } from "@/types/enums";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

describe("Footer", () => {
  it("uses the subdued page-shell border", () => {
    render(<Footer />);

    expect(screen.getByRole("contentinfo")).toHaveClass("tw-border-iron-900");
  });

  it("sets its links in iron-400 when asked for light links", () => {
    const { unmount } = render(<Footer />);
    expect(
      screen.getByRole("link", { name: /@punk6529/i }).className
    ).toContain("tw-text-iron-500");
    unmount();
    render(<Footer lightLinks />);
    expect(
      screen.getByRole("link", { name: /@punk6529/i }).className
    ).toContain("tw-text-iron-400");
  });

  it("announces each social handle once and keeps the icons decorative", () => {
    render(<Footer />);
    const punk = screen.getByRole("link", { name: "@punk6529" });
    expect(punk).toHaveAttribute("href", "https://x.com/punk6529");
    const collections = screen.getByRole("link", { name: "@6529Collections" });
    expect(collections).toHaveAttribute(
      "href",
      "https://x.com/6529Collections"
    );
    const github = screen.getByRole("link", { name: "6529-Collections" });
    expect(github).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections"
    );
    const images = screen.getAllByRole("presentation");
    expect(images).toHaveLength(3);
    for (const image of images) {
      expect(image).toHaveAttribute("alt", "");
    }
    for (const link of [punk, collections, github]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(punk.parentElement?.textContent).not.toContain("||");
  });

  it("lazy-loads the social icons so server rendering does not preload them", () => {
    render(<Footer />);
    for (const image of screen.getAllByRole("presentation")) {
      expect(image).toHaveAttribute("loading", "lazy");
    }

    const html = renderToString(<Footer />);
    expect(html).not.toMatch(/rel="preload"/);
  });

  it("updates the page links with the selected language and keeps their order", () => {
    const { rerender } = render(
      <RouteLanguageContext.Provider value="en-US">
        <Footer />
      </RouteLanguageContext.Provider>
    );
    const destinations = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    rerender(
      <RouteLanguageContext.Provider value="de-DE">
        <Footer />
      </RouteLanguageContext.Provider>
    );

    expect(screen.getByRole("contentinfo")).toHaveAttribute("lang", "de-DE");
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      destinations
    );
    const pages = links.slice(3, -1);
    expect(pages.map((link) => link.textContent)).toEqual([
      "Nutzungsbedingungen",
      "Datenschutzerklärung",
      "Urheberrecht",
      "Cookie-Richtlinie",
      "Lizenz",
      "6529-Apps",
      "API",
      "Kontakt",
    ]);
    for (const page of pages) {
      expect(page).toHaveAttribute("lang", "de-DE");
      expect(page).toHaveAttribute("target", "_self");
    }
    const status = screen.getByRole("link", { name: "Status" });
    expect(status).toHaveAttribute("lang", "de-DE");
    expect(status).toHaveAttribute("target", "_blank");
    expect(status).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("labels the service status destination in French", async () => {
    await loadLocaleMessages("fr-FR");
    render(
      <RouteLanguageContext.Provider value="fr-FR">
        <Footer />
      </RouteLanguageContext.Provider>
    );
    const link = screen.getByRole("link", { name: "État des services" });
    expect(link).toHaveAttribute("href", "https://status.6529.io/");
    expect(link).toHaveAttribute("lang", "fr-FR");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders policy and contact links", () => {
    render(<Footer />);
    expect(
      screen.getByRole("link", { name: "Terms of Service" })
    ).toHaveAttribute("href", `/about/${AboutSection.TERMS_OF_SERVICE}`);
    expect(
      screen.getByRole("link", { name: "Privacy Policy" })
    ).toHaveAttribute("href", `/about/${AboutSection.PRIVACY_POLICY}`);
    expect(screen.getByRole("link", { name: "Copyright" })).toHaveAttribute(
      "href",
      `/about/${AboutSection.COPYRIGHT}`
    );
    expect(screen.getByRole("link", { name: "Cookie Policy" })).toHaveAttribute(
      "href",
      `/about/${AboutSection.COOKIE_POLICY}`
    );
    expect(screen.getByRole("link", { name: "License" })).toHaveAttribute(
      "href",
      `/about/${AboutSection.LICENSE}`
    );
    expect(screen.getByRole("link", { name: "API" })).toHaveAttribute(
      "href",
      "/tools/api"
    );
    expect(screen.getByRole("link", { name: "Contact Us" })).toHaveAttribute(
      "href",
      `/about/${AboutSection.CONTACT_US}`
    );
    expect(screen.getByRole("link", { name: "Status" })).toHaveAttribute(
      "href",
      "https://status.6529.io/"
    );
  });

  it("renders the 6529 Apps link between License and API in the same tab", () => {
    render(<Footer />);

    const licenseLink = screen.getByRole("link", { name: "License" });
    const appsLink = screen.getByRole("link", { name: "6529 Apps" });
    const apiLink = screen.getByRole("link", { name: "API" });

    expect(appsLink).toHaveAttribute("href", "/about/6529-apps");
    expect(appsLink).toHaveAttribute("target", "_self");
    expect(appsLink.previousElementSibling).toBe(licenseLink);
    expect(appsLink.nextElementSibling).toBe(apiLink);
  });

  it("spaces wrapping link rows with gaps instead of separator characters", () => {
    render(<Footer />);

    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).not.toContain("|");
    for (const row of Array.from(footer.children)) {
      expect(row).toHaveClass("tw-flex-wrap", "tw-gap-x-5");
      for (const item of Array.from(row.children)) {
        expect(item.tagName).toBe("A");
      }
    }
  });
});
