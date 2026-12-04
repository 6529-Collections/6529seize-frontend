import { render, screen } from "@testing-library/react";
import { E2eeMessagesSection } from "@/components/e2ee/sidebar/E2eeMessagesSection";
import { contextFor, E2eeTestProvider } from "./fakeE2eeEngine";

let mockLegacyDmsClosed = true;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => mockLegacyDmsClosed,
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/messages",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}));

function renderSection(
  availability: "proxy" | "unavailable",
  collapsed = false
) {
  return render(
    <E2eeTestProvider value={contextFor(null, { availability })}>
      <E2eeMessagesSection collapsed={collapsed} variant="app" />
    </E2eeTestProvider>
  );
}

describe("E2eeMessagesSection once unencrypted DMs are closed", () => {
  beforeEach(() => {
    mockLegacyDmsClosed = true;
  });

  it("tells a proxy why the messages list is empty", () => {
    renderSection("proxy");
    expect(
      screen.getByRole("heading", {
        name: "Not available while acting as a proxy",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Encrypted messages belong to your own profile. Switch back to your profile to use them."
      )
    ).toBeInTheDocument();
  });

  it("stays empty for a proxy while unencrypted DMs are still listed", () => {
    mockLegacyDmsClosed = false;
    const { container } = renderSection("proxy");
    expect(container).toBeEmptyDOMElement();
  });

  it("stays empty in the collapsed sidebar", () => {
    const { container } = renderSection("proxy", true);
    expect(container).toBeEmptyDOMElement();
  });

  it("leaves a signed-out session to the list's own sign-in prompt", () => {
    const { container } = renderSection("unavailable");
    expect(container).toBeEmptyDOMElement();
  });
});
