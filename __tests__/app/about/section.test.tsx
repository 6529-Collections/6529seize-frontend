/**
 * @jest-environment jsdom
 */

import AboutPage, { generateMetadata } from "@/app/about/[section]/page";
import { publicEnv } from "@/config/env";
import { AboutSection } from "@/types/enums";
import { render, screen } from "@testing-library/react";
import { notFound, redirect } from "next/navigation";

jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
  notFound: jest.fn(),
}));

jest.mock("@/components/about/About", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="about-component" />),
}));

const domain = new URL(publicEnv.BASE_ENDPOINT).hostname;

describe("AboutPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("redirects old tos path", async () => {
    await AboutPage({
      params: Promise.resolve({ section: "tos" }),
    } as any);

    expect(redirect).toHaveBeenCalledWith("/about/terms-of-service");
  });

  it("calls notFound for invalid section", async () => {
    await AboutPage({
      params: Promise.resolve({ section: "bad-section" }),
    } as any);

    expect(notFound).toHaveBeenCalled();
  });

  it("renders About component for valid section", async () => {
    const props = {
      params: Promise.resolve({ section: AboutSection.MEMES }),
    };

    const element = await AboutPage(props as any);

    render(element);

    expect(await screen.findByTestId("about-component")).toBeInTheDocument();
  });

  it("uses the modern About surface for Legal sections", async () => {
    const element = await AboutPage({
      params: Promise.resolve({ section: AboutSection.LICENSE }),
    });

    const { container } = render(element);

    expect(screen.queryByRole("main")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(
      "tw-border-r",
      "tw-border-iron-800",
      "tw-bg-[#0D0D0F]"
    );
  });

  it.each([
    AboutSection.MINTING,
    AboutSection.NAKAMOTO_THRESHOLD,
    AboutSection.FAQ,
    AboutSection.APPLY,
    AboutSection.CONTACT_US,
  ])("uses the modern About surface for %s", async (section) => {
    const element = await AboutPage({
      params: Promise.resolve({ section }),
    });

    const { container } = render(element);

    expect(screen.queryByRole("main")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(
      "tw-border-r",
      "tw-border-iron-800",
      "tw-bg-[#0D0D0F]"
    );
  });
});

describe("generateMetadata", () => {
  it("returns TOS metadata for tos", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ section: "tos" }),
    } as any);

    expect(meta).toEqual({
      title: "Terms of Service",
      description: "About",
    });
  });

  it("returns default About metadata for unknown", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ section: "bad-section" }),
    } as any);

    expect(meta.title).toBe("About");
    expect(meta.description).toBe(`About | ${domain}`);
  });

  it("returns correct metadata for valid section", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ section: AboutSection.MEMES }),
    } as any);

    expect(meta.title).toContain("Memes");
    expect(meta.description).toContain("The Memes is a collection of art NFTs");
  });
});
