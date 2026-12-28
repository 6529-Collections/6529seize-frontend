import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { act, render, screen, within } from "@testing-library/react";
import React from "react";
import WaveHeader from "@/components/waves/header/WaveHeader";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { AuthContext } from "@/components/auth/Auth";
import {
  mockDefaultTimeZone,
  renderServerThenHydrate,
} from "@/__tests__/utils/timeZoneHydration";

jest.mock("@/components/waves/header/WaveHeaderFollow", () => ({
  __esModule: true,
  default: (props: any) => (
    <div
      data-full-width={String(props.fullWidth)}
      data-testid="wave-header-follow"
    />
  ),
  WaveFollowBtnSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
  },
}));
jest.mock(
  "@/components/waves/header/options/WaveHeaderOptions",
  () => (props: any) => (
    <div
      data-testid="wave-header-options"
      data-show-owner={String(props.showOwnerActions)}
    />
  )
);
jest.mock("@/components/waves/header/name/WaveHeaderName", () => () => (
  <div data-testid="name" />
));
jest.mock("@/components/waves/header/WaveHeaderFollowers", () => () => <div />);
jest.mock("@/components/waves/header/WaveHeaderPinButton", () => () => (
  <div data-testid="wave-header-pin" />
));
jest.mock("@/components/waves/header/WaveHeaderShareButton", () => () => (
  <button type="button">Copy wave link</button>
));
jest.mock("@/components/waves/WavePicture", () => () => <div />);
jest.mock("@/components/waves/specs/WaveAuthor", () => ({
  __esModule: true,
  default: ({ wave }: { wave: { author: { handle: string } } }) => (
    <a href={`/${wave.author.handle}`}>{wave.author.handle}</a>
  ),
}));
jest.mock(
  "@/components/waves/specs/WaveNotificationSettings",
  () =>
    ({ wave }: any) => (
      <div data-testid="wave-notification-settings">
        {wave.subscribed_actions.length > 0 ? (
          <button type="button" aria-label="Open notification settings" />
        ) : (
          <button type="button" aria-label="Mute wave" />
        )}
      </div>
    )
);
jest.mock("@/helpers/waves/waves.helpers", () => ({ canEditWave: jest.fn() }));

const { canEditWave } = require("@/helpers/waves/waves.helpers");

const baseWave: any = {
  id: "w",
  name: "Wave",
  created_at: 0,
  picture: "p",
  author: { handle: "a", banner1_color: "#000", banner2_color: "#111" },
  contributors_overview: [],
  metrics: { drops_count: 1 },
  chat: { scope: { group: { is_direct_message: false } } },
  wave: { type: ApiWaveType.Chat },
  subscribed_actions: [],
};

describe("WaveHeader", () => {
  beforeEach(() => {
    (canEditWave as jest.Mock).mockReset();
    (canEditWave as jest.Mock).mockReturnValue(false);
  });

  const wrapper = (wave: any, props?: any, auth?: any) =>
    render(
      <AuthContext.Provider
        value={
          { connectedProfile: null, activeProfileProxy: null, ...auth } as any
        }
      >
        <WaveHeader wave={wave} onFollowersClick={jest.fn()} {...props} />
      </AuthContext.Provider>
    );

  // baseWave was created at the epoch, 1970-01-01T00:00Z. The visible date is
  // the viewer's local day, so Los Angeles is still on December 31.
  it.each([
    ["UTC", "Jan 1, 1970"],
    ["America/Los_Angeles", "Dec 31, 1969"],
    ["Pacific/Auckland", "Jan 1, 1970"],
  ])(
    "shows the creator and creation date in one row below the title in %s",
    (zone, createdText) => {
      const restoreTimeZone = mockDefaultTimeZone(zone);
      try {
        wrapper(baseWave);
        const title = screen.getByTestId("name");
        const creator = screen.getByRole("link", { name: "a" });
        const created = screen.getByTestId("wave-creation-date");
        expect(created).toHaveTextContent(createdText);

        expect(creator).toBeVisible();
        expect(creator).toHaveAttribute("href", "/a");
        expect(creator.parentElement).toContainElement(created);
        expect(created).toHaveAttribute("datetime", "1970-01-01T00:00:00.000Z");
        expect(screen.queryByText("Created by")).not.toBeInTheDocument();
        expect(screen.queryByText("Creator")).not.toBeInTheDocument();
        expect(title.compareDocumentPosition(creator)).toBe(
          Node.DOCUMENT_POSITION_FOLLOWING
        );
        expect(creator.compareDocumentPosition(created)).toBe(
          Node.DOCUMENT_POSITION_FOLLOWING
        );
      } finally {
        restoreTimeZone();
      }
    }
  );

  it("hydrates the server creation date, then shows it in the viewer's zone", async () => {
    // 11:27 UTC on Oct 12 is already Oct 13 in Auckland.
    const createdAt = Date.parse("2026-10-12T11:27:11.000Z");
    const result = await renderServerThenHydrate(
      <WaveHeader
        wave={{ ...baseWave, created_at: createdAt }}
        onFollowersClick={jest.fn()}
      />,
      { serverTimeZone: "UTC", clientTimeZone: "Pacific/Auckland" }
    );
    try {
      expect(result.serverHtml).toContain("Oct 12, 2026, UTC");
      expect(result.serverHtml).toContain('data-testid="wave-creation-date"');
      expect(result.recoverableErrors).toEqual([]);
      expect(result.hydrationConsoleErrors).toEqual([]);
      const created = within(result.container).getByTestId(
        "wave-creation-date"
      );
      expect(created).toHaveAttribute("datetime", "2026-10-12T11:27:11.000Z");
      expect(created).toHaveTextContent(/^Oct 13, 2026$/);
    } finally {
      await result.cleanup();
    }
  });

  it.each([
    ["logged out", null],
    ["non-author", { connectedProfile: { handle: "bob" } }],
    ["author", { connectedProfile: { handle: "a" } }],
    ["proxy", { connectedProfile: { handle: "bob" }, activeProfileProxy: {} }],
  ])("keeps sharing available to a %s viewer", (_state, auth) => {
    wrapper(baseWave, undefined, auth);
    expect(
      screen.getByRole("button", { name: "Copy wave link" })
    ).toBeInTheDocument();
  });

  it("does not offer sharing for a DM", () => {
    wrapper({
      ...baseWave,
      chat: { scope: { group: { is_direct_message: true } } },
    });
    expect(screen.queryByRole("button", { name: "Copy wave link" })).toBeNull();
  });

  it("shows drop icon when wave not chat", () => {
    wrapper({ ...baseWave, wave: { type: ApiWaveType.Approve } });
    expect(document.querySelector("svg")).toBeInTheDocument();
  });

  it("omits drop icon for chat waves and applies ring classes", () => {
    const { container } = wrapper(baseWave, {
      useRing: false,
      useRounded: false,
    });
    expect(document.querySelector("svg")).toBeNull();
    expect(container.firstChild?.firstChild).not.toHaveClass("tw-ring-1");
  });

  it("shows picture edit action for editable non-DM waves", () => {
    (canEditWave as jest.Mock).mockReturnValue(true);
    wrapper(baseWave);
    const editPicture = screen.getByLabelText("Edit wave picture");
    expect(editPicture).toBeInTheDocument();
    expect(screen.getAllByLabelText("Edit wave picture")).toHaveLength(1);
    expect(editPicture).toHaveAttribute("aria-haspopup", "dialog");
    expect(editPicture).toHaveClass(
      "tw-flex",
      "tw-opacity-0",
      "focus-visible:tw-opacity-100",
      "desktop-hover:group-hover:tw-opacity-100",
      "touch-only:tw-opacity-100"
    );
  });

  it("hides picture edit action for DM waves even when editable", () => {
    (canEditWave as jest.Mock).mockReturnValue(true);
    wrapper({
      ...baseWave,
      chat: { scope: { group: { is_direct_message: true } } },
    });
    expect(screen.queryByLabelText("Edit wave picture")).toBeNull();
  });

  it("shows pin action for root waves", () => {
    wrapper({ ...baseWave, subscribed_actions: ["drop_created"] }, undefined, {
      connectedProfile: { handle: "alice" },
    });

    expect(screen.getByTestId("wave-header-pin")).toBeInTheDocument();
  });

  it("mounts notification settings for connected users before joining", () => {
    wrapper(baseWave, undefined, {
      connectedProfile: { handle: "alice" },
    });

    expect(
      screen.getByTestId("wave-notification-settings")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Mute wave")).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Open notification settings")
    ).not.toBeInTheDocument();
  });

  it("hides pin action for subwaves", () => {
    wrapper(
      {
        ...baseWave,
        parent_wave: { id: "parent-wave" },
      },
      undefined,
      { connectedProfile: { handle: "alice" } }
    );

    expect(screen.queryByTestId("wave-header-pin")).toBeNull();
  });

  it("does not mount owner options for admin-eligible non-owner waves", () => {
    wrapper(
      {
        ...baseWave,
        wave: {
          ...baseWave.wave,
          authenticated_user_eligible_for_admin: true,
        },
      },
      undefined,
      { connectedProfile: { handle: "alice" } }
    );

    expect(screen.queryByTestId("wave-header-options")).toBeNull();
  });

  it("does not mount owner options for admin-eligible subwaves when not owner", () => {
    wrapper(
      {
        ...baseWave,
        parent_wave: { id: "parent-wave" },
        wave: {
          ...baseWave.wave,
          authenticated_user_eligible_for_admin: true,
        },
      },
      undefined,
      { connectedProfile: { handle: "alice" } }
    );

    expect(screen.queryByTestId("wave-header-options")).toBeNull();
  });

  it("shows owner options for subwaves without showing pin", () => {
    wrapper(
      {
        ...baseWave,
        parent_wave: { id: "parent-wave" },
      },
      undefined,
      { connectedProfile: { handle: "a" } }
    );

    expect(screen.getByTestId("wave-header-options")).toHaveAttribute(
      "data-show-owner",
      "true"
    );
    expect(
      screen.getByTestId("wave-header-options").parentElement?.className
    ).toContain("tw-mt-3.5");
    expect(screen.queryByTestId("wave-header-pin")).toBeNull();
  });

  it("places pin in the main action row and owner options beside the title", () => {
    wrapper({ ...baseWave, subscribed_actions: ["drop_created"] }, undefined, {
      connectedProfile: { handle: "a" },
    });

    const follow = screen.getByTestId("wave-header-follow");
    const notifications = screen.getByTestId("wave-notification-settings");
    const options = screen.getByTestId("wave-header-options");
    const pin = screen.getByTestId("wave-header-pin");
    const topActionRow = follow.parentElement?.parentElement;

    expect(topActionRow).toHaveClass(
      "tw-mt-8",
      "tw-flex",
      "tw-min-w-0",
      "tw-flex-1",
      "tw-justify-end"
    );
    expect(notifications.parentElement?.parentElement).toBe(topActionRow);
    expect(pin.parentElement?.parentElement).toBe(topActionRow);
    expect(options.parentElement).not.toBe(topActionRow);
  });

  it("shows wave trust stats in the about header for logged-out users", () => {
    wrapper({
      ...baseWave,
      wave_score: {
        visibility_score: 94.9,
        quality_score: 93.4,
        hotness_score: 97.69,
      },
      wave_rep: { total_rep: 494061, authenticated_user_contribution: null },
    });

    const stats = screen.getByLabelText("Wave trust stats");
    expect(within(stats).getByText("Score")).toBeInTheDocument();
    expect(within(stats).getByText("95")).toBeInTheDocument();
    expect(within(stats).getByText("Quality")).toBeInTheDocument();
    expect(within(stats).getByText("93")).toBeInTheDocument();
    expect(within(stats).getByText("Hot")).toBeInTheDocument();
    expect(within(stats).getByText("98")).toBeInTheDocument();
    expect(within(stats).getByText("Wave REP")).toBeInTheDocument();
    expect(within(stats).getByText("494.1K")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Wave REP/i })).toBeNull();
  });

  it.each<[MessageLocale, number, string]>([
    ["cs-CZ", 0, "Příspěvků"],
    ["cs-CZ", 1, "Příspěvek"],
    ["cs-CZ", 2, "Příspěvky"],
    ["cs-CZ", 4, "Příspěvky"],
    ["cs-CZ", 5, "Příspěvků"],
    ["cs-CZ", 22, "Příspěvků"],
    ["sk-SK", 3, "Príspevky"],
    ["sk-SK", 5, "Príspevkov"],
    ["pl-PL", 12, "Postów"],
    ["pl-PL", 22, "Posty"],
    ["uk-UA", 12, "Дописів"],
    ["uk-UA", 22, "Дописи"],
    ["bs-Latn-BA", 24, "Objave"],
    ["sr-Cyrl-RS", 24, "Објаве"],
    ["hr-HR", 12, "Objava"],
    ["hr-HR", 22, "Objave"],
    ["ro-RO", 19, "Postări"],
    ["ro-RO", 20, "de postări"],
    ["en-GB", 2, "Posts"],
  ])("shows the %s post label for %i", (locale, count, label) => {
    wrapper({
      ...baseWave,
      contributors_overview: [{ contributor_identity: "a" }],
      metrics: { drops_count: count },
    });
    try {
      act(() => setLanguagePreference(locale));
      const number = formatInteger(locale, count);
      expect(screen.getByText(label).textContent).toBe(`${number} ${label}`);
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("updates post counts, trust stats and REP in place when the language changes", () => {
    wrapper(
      {
        ...baseWave,
        contributors_overview: [{ contributor_identity: "a" }],
        metrics: { drops_count: 12345 },
        wave_score: { visibility_score: 94.9 },
        wave_rep: { total_rep: 494061, authenticated_user_contribution: null },
      },
      undefined,
      { connectedProfile: { handle: "alice" } }
    );
    const stats = screen.getByLabelText("Wave trust stats");
    const action = screen.getByRole("button", {
      name: /Add Wave REP to this wave/i,
    });
    const posts = screen.getByText("12,345");
    try {
      act(() => setLanguagePreference("de-DE"));
      expect(posts).toHaveTextContent(formatInteger("de-DE", 12345));
      expect(posts.parentElement).toHaveTextContent(
        t("de-DE", "waves.header.postLabel.other")
      );
      expect(stats).toHaveAttribute(
        "aria-label",
        t("de-DE", "waves.score.details.statsAriaLabel")
      );
      expect(action).toHaveAttribute(
        "aria-label",
        t("de-DE", "waves.rep.action.addAriaLabel")
      );
      expect(
        within(action).getByText(t("de-DE", "waves.rep.action.add"))
      ).toBeVisible();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("does not show wave trust stats for DMs", () => {
    wrapper({
      ...baseWave,
      chat: { scope: { group: { is_direct_message: true } } },
      wave_score: {
        visibility_score: 94.9,
        quality_score: 93.4,
        hotness_score: 97.69,
      },
      wave_rep: { total_rep: 494061, authenticated_user_contribution: null },
    });

    expect(screen.queryByLabelText("Wave trust stats")).toBeNull();
  });

  it("shows a visible Add REP action for eligible non-author waves", () => {
    wrapper(
      {
        ...baseWave,
        wave_rep: { total_rep: 1250, authenticated_user_contribution: null },
      },
      undefined,
      { connectedProfile: { handle: "alice" } }
    );

    expect(
      screen.getByRole("button", { name: /Add Wave REP to this wave/i })
    ).toBeInTheDocument();
    const addButton = screen.getByRole("button", {
      name: /Add Wave REP to this wave/i,
    });
    expect(within(addButton).getByText("Add REP")).toBeInTheDocument();
    expect(within(addButton).queryByText("1.3K")).toBeNull();
    expect(screen.getByText("1.3K")).toBeInTheDocument();
  });

  it("shows an edit REP action when the user already contributed", () => {
    wrapper(
      {
        ...baseWave,
        wave_rep: {
          total_rep: 1250,
          authenticated_user_contribution: 25,
        },
      },
      undefined,
      { connectedProfile: { handle: "alice" } }
    );

    expect(
      screen.getByRole("button", { name: /Edit your Wave REP/i })
    ).toBeInTheDocument();
    expect(screen.getByText("Edit REP")).toBeInTheDocument();
  });
});
