import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { CLASSIFICATIONS } from "@/entities/IProfile";
import UserPageHeaderName from "@/components/user/user-page-header/name/UserPageHeaderName";
import { mockDefaultTimeZone } from "@/__tests__/utils/timeZoneHydration";

jest.mock(
  "@/components/user/user-page-header/name/UserPageHeaderNameWrapper",
  () => ({
    __esModule: true,
    default: (props: any) => (
      <div data-testid="name-wrapper">{props.children}</div>
    ),
  })
);

jest.mock(
  "@/components/user/user-page-header/name/classification/UserPageClassificationWrapper",
  () => ({
    __esModule: true,
    default: (props: any) => (
      <div data-testid="classification">{props.children}</div>
    ),
  })
);

jest.mock(
  "@/components/user/utils/user-cic-type/UserCICTypeIconWrapper",
  () => ({
    __esModule: true,
    default: () => <div data-testid="cic-icon" />,
  })
);

jest.mock(
  "@/components/user/user-page-header/name/ProfileCurationBadge",
  () => ({
    __esModule: true,
    default: (props: any) => (
      <div
        data-testid="profile-curation-badge"
        data-profile-wave-id={props.profile.profile_wave_id ?? ""}
      />
    ),
  })
);

const baseProfile: ApiIdentity = {
  id: "1",
  handle: null,
  normalised_handle: null,
  pfp: null,
  cic: 0,
  rep: 0,
  level: 0,
  tdh: 0,
  consolidation_key: "",
  display: "",
  primary_wallet: "",
  banner1: null,
  banner2: null,
  classification: ApiProfileClassification.Pseudonym,
  sub_classification: null,
  active_main_stage_submission_ids: [],
  winner_main_stage_drop_ids: [],
  artist_of_prevote_cards: [],
  profile_wave_id: null,
  is_wave_creator: false,
};

function renderComponent(
  profile: Partial<ApiIdentity>,
  mainAddress = "0xabc",
  profileEnabledAt: string | null = null
) {
  const combined = { ...baseProfile, ...profile } as ApiIdentity;
  return render(
    <UserPageHeaderName
      profile={combined}
      canEdit={false}
      mainAddress={mainAddress}
      level={combined.level}
      profileEnabledAt={profileEnabledAt}
    />
  );
}

describe("UserPageHeaderName", () => {
  it("updates the classification and dates without changing the profile name", async () => {
    await loadLocaleMessages("fr-FR");
    renderComponent(
      { handle: "Alice", validator_since: Date.UTC(2026, 10, 13) },
      "0x123",
      "2023-12-15T12:00:00.000Z"
    );
    expect(screen.getByText("Pseudonym")).toBeInTheDocument();
    try {
      act(() => setLanguagePreference("fr-FR"));
      expect(screen.getByText("Pseudonyme")).toBeInTheDocument();
      expect(
        screen.getByText("A rejoint 6529.io en déc. 2023")
      ).toBeInTheDocument();
      expect(screen.getByText("Historique sur le réseau")).toBeInTheDocument();
      expect(
        screen.getByText("Validateur inscrit depuis le 13 nov. 2026")
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Alice" })
      ).toBeInTheDocument();
      act(() => setLanguagePreference("en-US"));
      expect(screen.getByText("Network history")).toBeInTheDocument();
      expect(
        screen.getByText("Joined 6529.io in Dec 2023")
      ).toBeInTheDocument();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("shows handle and classification when handle exists", () => {
    renderComponent({
      handle: "Alice",
      classification: ApiProfileClassification.Bot,
    });
    expect(
      screen.getByRole("heading", { level: 1, name: "Alice" })
    ).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(
      screen.getByText(CLASSIFICATIONS[ApiProfileClassification.Bot].title)
    ).toBeInTheDocument();
  });

  it("shows the test prefix even when the display name omits it", () => {
    renderComponent({ handle: "t-riverbot", display: "riverbot" });
    expect(screen.getByText("T-riverbot")).toBeVisible();
  });

  it("shows display when handle missing", () => {
    renderComponent({ handle: null, display: "Display Name" });
    expect(screen.getByText("Display Name")).toBeInTheDocument();
  });

  it("falls back to main address when no other name", () => {
    renderComponent({ handle: null, display: "" }, "0x123");
    expect(screen.getByText("0x123")).toBeInTheDocument();
  });

  it("renders the lowercased main address for wallet-only profiles", () => {
    renderComponent(
      { handle: null, display: "", primary_wallet: "0xAbCdEf" },
      "0xabcdef"
    );
    expect(screen.getByText("0xabcdef")).toBeInTheDocument();
    expect(screen.queryByText("0xAbCdEf")).not.toBeInTheDocument();
  });

  it("shows a robot emoji for AI classification", () => {
    renderComponent({
      handle: "Robo",
      classification: ApiProfileClassification.Ai,
    });

    expect(screen.getByText("🤖")).toBeInTheDocument();
    expect(screen.getByText("AI profile")).toHaveClass("tw-sr-only");
    expect(screen.getByTestId("name-wrapper")).toHaveTextContent("Robo");
  });

  it("does not show a robot emoji for non-AI classifications", () => {
    renderComponent({
      handle: "Alice",
      classification: ApiProfileClassification.Organization,
    });

    expect(screen.queryByText("🤖")).not.toBeInTheDocument();
  });

  it("passes profile wave data through the profile curation badge", () => {
    renderComponent({
      handle: "Alice",
      profile_wave_id: "featured-wave",
    });

    expect(screen.getByTestId("profile-curation-badge")).toHaveAttribute(
      "data-profile-wave-id",
      "featured-wave"
    );
  });

  // The label formats an instant without a zone, so it shows the month in the
  // viewer's zone. 2024-01-01T00:00Z is still December 31 in Los Angeles.
  it.each([
    ["UTC", "Joined 6529.io in Jan 2024"],
    ["America/Los_Angeles", "Joined 6529.io in Dec 2023"],
    ["Pacific/Auckland", "Joined 6529.io in Jan 2024"],
  ])("renders the message-backed profile-enabled date in %s", (zone, label) => {
    const restoreTimeZone = mockDefaultTimeZone(zone);
    try {
      renderComponent({ handle: "Alice" }, "0x123", "2024-01-01T00:00:00.000Z");

      expect(screen.getByText(label)).toBeInTheDocument();
    } finally {
      restoreTimeZone();
    }
  });

  describe("validator since", () => {
    const VALIDATOR_SINCE = Date.UTC(2026, 10, 13);

    it("shows the validator date after the profile-enabled date", () => {
      renderComponent(
        { handle: "Alice", validator_since: VALIDATOR_SINCE },
        "0x123",
        "2024-01-01T00:00:00.000Z"
      );

      const enabled = screen.getByText(/^Joined 6529\.io /);
      const validator = screen.getByText(
        "Validator on record since Nov 13, 2026"
      );
      expect(
        enabled.compareDocumentPosition(validator) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      // A wrapped line never starts with a bullet.
      expect(
        validator.parentElement?.querySelector('span[aria-hidden="true"]')
      ).toBeNull();
    });

    it("shows the line once, after the 6529.io date and the chain date", () => {
      render(
        <UserPageHeaderName
          profile={
            {
              ...baseProfile,
              handle: "Alice",
              // A different day from the chain date, so the two lines can't
              // pass for each other.
              validator_since: Date.UTC(2026, 10, 20),
            } as ApiIdentity
          }
          canEdit={false}
          mainAddress="0x123"
          level={0}
          profileEnabledAt="2024-01-01T00:00:00.000Z"
          metaAccessory={<p>Identity created onchain Nov 13, 2026</p>}
        />
      );

      expect(screen.getAllByText(/Validator on record since/)).toHaveLength(1);
      const site = screen.getByText(/^Joined 6529\.io /);
      const validator = screen.getByText(
        "Validator on record since Nov 20, 2026"
      );
      const chain = screen.getByText("Identity created onchain Nov 13, 2026");
      // The two "On … since" dates sit together; the role follows them.
      expect(
        site.compareDocumentPosition(chain) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(
        chain.compareDocumentPosition(validator) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it("shows the validator date when there is no profile-enabled date", () => {
      renderComponent({ handle: "Alice", validator_since: VALIDATOR_SINCE });

      expect(
        screen.getByText("Validator on record since Nov 13, 2026")
      ).toBeInTheDocument();
    });

    // One header, one date format: short, as the 6529 Network date is.
    it("writes the month short, September too", () => {
      renderComponent({
        handle: "Alice",
        validator_since: Date.UTC(2026, 8, 30),
      });

      expect(screen.getByText(/^Validator on record since /).textContent).toBe(
        "Validator on record since Sep 30, 2026"
      );
    });

    it("shows nothing for an identity that is not a validator", () => {
      renderComponent({ handle: "Alice" }, "0x123", "2024-01-01T00:00:00.000Z");

      expect(
        screen.queryByText(/Validator on record since/)
      ).not.toBeInTheDocument();
    });

    it("leaves the line out of the title-only variant", () => {
      render(
        <UserPageHeaderName
          profile={{ ...baseProfile, validator_since: VALIDATOR_SINCE }}
          canEdit={false}
          mainAddress="0xabc"
          level={0}
          profileEnabledAt={null}
          variant="title"
        />
      );

      expect(
        screen.queryByText(/Validator on record since/)
      ).not.toBeInTheDocument();
    });

    // The date is the UTC day the API names: November 13 for every viewer.
    it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland"])(
      "prints the UTC day in %s",
      (zone) => {
        const restoreTimeZone = mockDefaultTimeZone(zone);
        try {
          renderComponent({
            handle: "Alice",
            validator_since: VALIDATOR_SINCE,
          });

          expect(
            screen.getByText("Validator on record since Nov 13, 2026")
          ).toBeInTheDocument();
        } finally {
          restoreTimeZone();
        }
      }
    );
  });
});
