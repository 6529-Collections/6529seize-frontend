import searchSource from "@/i18n/catalogs/header-search/en-US.json";
import {
  compareLocalized,
  formatDate,
  formatDecimalString,
  formatInteger,
  formatNumber,
  formatRelativeTime,
  formatTime,
  selectPluralCategory,
} from "@/i18n/format";
import { getLocaleDictionary } from "@/i18n/localeDictionaries";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  isSupportedLocale,
  normalizeLocale,
} from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import { DE_DE_MESSAGES } from "@/i18n/messages/de-DE";
import { EN_GB_MESSAGES } from "@/i18n/messages/en-GB";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { ES_ES_MESSAGES } from "@/i18n/messages/es-ES";
import { FR_FR_MESSAGES } from "@/i18n/messages/fr-FR";

// Exercise English fallback with the optional sitewide overlays absent.
// sitewideMessages.test.ts checks the real overlays against the live registry.
jest.mock("@/i18n/catalogs/sitewide/fr-FR.json", () => ({}));
jest.mock("@/i18n/catalogs/sitewide/es-ES.json", () => ({}));
jest.mock("@/i18n/catalogs/sitewide/de-DE.json", () => ({}));

const PROFILE_WAVE_FEED_MESSAGE_KEYS = [
  "waves.profileFeed.title",
  "waves.profileFeed.description",
  "waves.profileFeed.errorTitle",
  "waves.profileFeed.errorDescription",
  "waves.profileFeed.emptyTitle",
  "waves.profileFeed.emptyDescription",
] as const;

const PROFILE_WAVE_FEED_DICTIONARIES = [
  EN_US_MESSAGES,
  EN_GB_MESSAGES,
  FR_FR_MESSAGES,
  ES_ES_MESSAGES,
  DE_DE_MESSAGES,
] as const;

const WAVE_POSTING_LABELS = [
  ["en-US", "Posting"],
  ["en-GB", "Posting"],
  ["fr-FR", "Publication en cours"],
  ["es-ES", "Publicando"],
  ["de-DE", "Beitrag wird veröffentlicht"],
] as const;

const NEW_VERSION_TOAST_LOCALE_MESSAGES = [
  {
    locale: "en-GB",
    refreshAction: "Refresh page",
    title: "A new version is available",
    eyebrow: "Yes, again!",
  },
  {
    locale: "fr-FR",
    refreshAction: "Actualiser la page",
    title: "Une nouvelle version est disponible",
    eyebrow: "Oui, encore !",
  },
  {
    locale: "es-ES",
    refreshAction: "Actualizar la página",
    title: "Hay una nueva versión disponible",
    eyebrow: "¡Sí, otra vez!",
  },
  {
    locale: "de-DE",
    refreshAction: "Seite aktualisieren",
    title: "Eine neue Version ist verfügbar",
    eyebrow: "Ja, schon wieder!",
  },
] as const;

const FILE_KIND_MESSAGE_KEYS = [
  "linkPreview.file.kind.archive",
  "linkPreview.file.kind.audio",
  "linkPreview.file.kind.binary",
  "linkPreview.file.kind.code",
  "linkPreview.file.kind.csv",
  "linkPreview.file.kind.document",
  "linkPreview.file.kind.image",
  "linkPreview.file.kind.pdf",
  "linkPreview.file.kind.presentation",
  "linkPreview.file.kind.spreadsheet",
  "linkPreview.file.kind.text",
  "linkPreview.file.kind.unknown",
  "linkPreview.file.kind.video",
] as const;

describe("frontend i18n helpers", () => {
  it.each(SUPPORTED_LOCALES)("resolves wave tab copy for %s", (locale) => {
    expect(t(locale, "wave.navigation.chat")).toBe("Chat");
    expect(t(locale, "wave.navigation.sales")).toBe("Sales");
    expect(t(locale, "wave.navigation.myStream")).toBe("My Stream");
    expect(t(locale, "wave.navigation.polls")).toBe("Polls");
    expect(t(locale, "wave.navigation.loadingSection")).toBe(
      "Loading section…"
    );
  });

  it("preserves Safe{Wallet} as a product name next to a nonce", () => {
    const key = "provenance.governance.post.done";
    const params = { Wallet: "replacement", nonce: 42 };
    const message = t("en-US", key, params);
    expect(message).toContain("Safe{Wallet}");
    expect(message).toContain("nonce 42");
    expect(tRich("en-US", key, params).join("")).toBe(message);
  });

  it("describes the effect of pausing and resuming results", () => {
    expect(t("en-US", "transactions.rows.votes.pause.line")).toContain(
      "Pauses results for a decision. Voting continues."
    );
    expect(t("en-US", "transactions.rows.votes.pauseEnd.line")).toContain(
      "Resumes results for a decision."
    );
  });

  it("keeps rich values in the message-defined order", () => {
    const artistLink = { type: "artist-link" } as const;

    expect(
      tRich("en-US", "about.gradient.design.artist", { artistLink })
    ).toEqual([
      "It is the artist's (",
      artistLink,
      ") preferred interpretation of his work and his vision for it in its purest form. It reminds us of the Chromie Squiggles Perfect Spectrums - much less flashy than the HyperRainbows, but it is an iykyk choice.",
    ]);
  });

  it("defines the initial supported locale set", () => {
    expect(DEFAULT_LOCALE).toBe("en-US");
    expect(SUPPORTED_LOCALES).toEqual([
      "en-US",
      "en-GB",
      "fr-FR",
      "es-ES",
      "de-DE",
    ]);
    expect(isSupportedLocale("en-GB")).toBe(true);
    expect(isSupportedLocale("en-us")).toBe(true);
    expect(isSupportedLocale("en-UK")).toBe(false);
    expect(normalizeLocale("en-us")).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale("DE-de")).toBe("de-DE");
    expect(normalizeLocale("en-UK")).toBe(DEFAULT_LOCALE);
  });

  it.each([
    "pt-BR",
    "es-MX",
    "fr",
    "en-GB-u-nu-latn",
    "constructor",
    "__proto__",
  ])("keeps explicit route locale matching strict for %s", (tag) => {
    expect(isSupportedLocale(tag)).toBe(false);
    expect(normalizeLocale(tag)).toBe(DEFAULT_LOCALE);
  });

  it("uses Brazilian Portuguese number and plural rules in search", () => {
    expect(formatInteger("pt-BR", 12345)).toBe("12.345");
    expect(selectPluralCategory("pt-BR", 0)).toBe("one");
    expect(selectPluralCategory("pt-BR", 2)).toBe("other");
  });

  it("translates known keys and falls back to en-US for missing locale keys", () => {
    expect(t("es-ES", "theMemes.sorting.sortBy")).toBe("Ordenar por");
    expect(
      t("fr-FR", "theMemes.card.linkAriaLabel", {
        name: "Meme",
        tokenId: "1",
      })
    ).toBe("Voir Meme, carte n° 1");
    expect(t("de-DE", "theMemes.documentTitle")).toBe("The Memes | Sammlungen");
    expect(t("en-US", "theMemes.mint.transaction.confirmWallet")).toBe(
      "Confirm in your wallet"
    );
    expect(t("fr-FR", "theMemes.mint.transaction.submitted")).toBe(
      "Transaction Submitted - SEIZING"
    );
    expect(
      t("de-DE", "theMemes.mint.transaction.errorDetails", {
        message: "Wallet rejected",
      })
    ).toBe("Wallet rejected");
    expect(t("en-US", "media.video.playPreview")).toBe("Play video preview");
    expect(t("en-US", "media.video.player")).toBe("Video player");
    expect(t("en-US", "media.video.seek")).toBe("Seek video");
    expect(t("en-GB", "media.video.exitFullscreen")).toBe("Exit full screen");
    expect(t("fr-FR", "media.video.play")).toBe("Lire la vidéo");
    expect(t("es-ES", "media.video.fullscreen")).toBe("Pantalla completa");
    expect(t("de-DE", "media.video.unsupported")).toBe(
      "Dein Browser unterstützt das Video-Tag nicht."
    );
    expect(t("fr-FR", "waves.leaderboard.timeline.nextWinner")).toBe(
      "Prochain gagnant"
    );
    expect(t("en-GB", "theMemes.detail.live.artwork.mintDateLabel")).toBe(
      "Mint date:"
    );
    expect(t("fr-FR", "theMemes.detail.live.artwork.mintDateLabel")).toBe(
      "Date de mint :"
    );
    expect(t("es-ES", "theMemes.detail.live.artwork.mintDateLabel")).toBe(
      "Fecha de mint:"
    );
    expect(t("de-DE", "theMemes.detail.live.artwork.mintDateLabel")).toBe(
      "Mint-Datum:"
    );
    expect(t("es-ES", "waves.leaderboard.timeline.status.completed")).toBe(
      "Completado"
    );
    expect(
      t("de-DE", "waves.leaderboard.timeline.unit.second.other", {
        count: 3,
      })
    ).toBe("3 Sekunden");
    for (const messages of NEW_VERSION_TOAST_LOCALE_MESSAGES) {
      expect(t(messages.locale, "newVersionToast.refreshAction")).toBe(
        messages.refreshAction
      );
      expect(t(messages.locale, "newVersionToast.title")).toBe(messages.title);
      expect(t(messages.locale, "newVersionToast.eyebrow")).toBe(
        messages.eyebrow
      );
    }
    expect(t("en-GB", "theMemes.sorting.sortBy")).toBe("Sort by");
    expect(t("fr-FR", "navigation.primary.ariaLabel")).toBe(
      t("en-US", "navigation.primary.ariaLabel")
    );
    expect(t("fr-FR", "theMemes.detail.tabs.collectors")).toBe("Collectors");
    expect(t("es-ES", "theMemes.detail.heading.card", { tokenId: 1 })).toBe(
      "Card 1"
    );
    expect(
      t("en-US", "memeLab.card.linkAriaLabel", {
        name: "Meme Lab NFT",
        tokenId: 1,
      })
    ).toBe("View Meme Lab NFT, Meme Lab card #1");
    expect(t("de-DE", "memeLab.sorting.sortBy")).toBe("Sort by");
    expect(
      t("fr-FR", "memeLab.results.collectionGridLabel", {
        collectionName: "6529 Intern JPGs",
      })
    ).toBe(
      t("en-US", "memeLab.results.collectionGridLabel", {
        collectionName: "6529 Intern JPGs",
      })
    );
    expect(
      t("en-US", "rememes.card.linkAriaLabel", {
        name: "ReMeme",
        tokenId: 1,
      })
    ).toBe("View ReMeme, ReMeme #1");
    expect(t("es-ES", "rememes.results.gridLabel")).toBe(
      t("en-US", "rememes.results.gridLabel")
    );
    expect(t("de-DE", "rememes.refresh.ariaLabel")).toBe(
      "Refresh ReMemes results"
    );
    expect(t("fr-FR", "user.collected.cards.listLabel")).toBe(
      t("en-US", "user.collected.cards.listLabel")
    );
    expect(t("de-DE", "user.collected.empty.noCards")).toBe(
      t("en-US", "user.collected.empty.noCards")
    );
    expect(t("fr-FR", "user.collected.filters.sortBy")).toBe(
      t("en-US", "user.collected.filters.sortBy")
    );
    expect(
      t("de-DE", "user.collected.stats.seasons.startedCount", {
        started: 2,
        total: 3,
      })
    ).toBe(
      t("en-US", "user.collected.stats.seasons.startedCount", {
        started: 2,
        total: 3,
      })
    );
    expect(t("fr-FR", "user.collected.stats.details.unavailable")).toBe(
      t("en-US", "user.collected.stats.details.unavailable")
    );
    expect(
      t("es-ES", "user.collected.stats.metrics.unique", {
        value: "465",
      })
    ).toBe(
      t("en-US", "user.collected.stats.metrics.unique", {
        value: "465",
      })
    );
    expect(t("fr-FR", "user.collected.stats.details.overview")).toBe(
      t("en-US", "user.collected.stats.details.overview")
    );
    expect(
      t("de-DE", "user.collected.stats.details.tables.overviewCaption")
    ).toBe(t("en-US", "user.collected.stats.details.tables.overviewCaption"));
    expect(
      t("es-ES", "user.collected.stats.details.seasonLabel", {
        seasonNumber: 1,
      })
    ).toBe(
      t("en-US", "user.collected.stats.details.seasonLabel", {
        seasonNumber: 1,
      })
    );
    expect(
      t("fr-FR", "user.collected.stats.details.uniqueProgress", {
        held: "1",
        total: "2",
      })
    ).toBe("1 / 2");
    expect(
      t("de-DE", "user.collected.stats.boostBreakdown.versionLink", {
        version: "1.4",
      })
    ).toBe(
      t("en-US", "user.collected.stats.boostBreakdown.versionLink", {
        version: "1.4",
      })
    );
    expect(t("fr-FR", "user.collected.stats.boostBreakdown.tableCaption")).toBe(
      t("en-US", "user.collected.stats.boostBreakdown.tableCaption")
    );
    expect(t("es-ES", "user.collected.stats.activityOverview.title")).toBe(
      t("en-US", "user.collected.stats.activityOverview.title")
    );
    expect(
      t("de-DE", "user.collected.stats.activityOverview.seasonLabel", {
        seasonNumber: 1,
      })
    ).toBe(
      t("en-US", "user.collected.stats.activityOverview.seasonLabel", {
        seasonNumber: 1,
      })
    );
    expect(t("fr-FR", "user.collected.stats.activityTabs.walletActivity")).toBe(
      t("en-US", "user.collected.stats.activityTabs.walletActivity")
    );
    expect(t("de-DE", "user.collected.stats.activityTabs.listLabel")).toBe(
      t("en-US", "user.collected.stats.activityTabs.listLabel")
    );
    expect(t("fr-FR", "user.collected.stats.walletActivity.title")).toBe(
      t("en-US", "user.collected.stats.walletActivity.title")
    );
    expect(
      t("de-DE", "user.collected.stats.walletActivity.filterButtonLabel", {
        filter: "All",
      })
    ).toBe("Wallet activity filter: All");
    expect(t("es-ES", "user.collected.stats.walletActivity.empty.mints")).toBe(
      t("en-US", "user.collected.stats.walletActivity.empty.mints")
    );
    expect(t("fr-FR", "user.collected.stats.distributions.title")).toBe(
      t("en-US", "user.collected.stats.distributions.title")
    );
    expect(
      t("de-DE", "user.collected.stats.distributions.tokenLinkAriaLabel", {
        collection: "The Memes",
        tokenId: 1,
      })
    ).toBe("View The Memes token #1");
    expect(t("fr-FR", "user.collected.stats.tdhHistory.title")).toBe(
      t("en-US", "user.collected.stats.tdhHistory.title")
    );
    expect(
      t("es-ES", "user.collected.stats.tdhHistory.chartAriaLabel", {
        title: "Total TDH",
      })
    ).toBe("Total TDH chart");
    expect(t("fr-FR", "user.profile.tabs.navigationLabel")).toBe(
      t("en-US", "user.profile.tabs.navigationLabel")
    );
    expect(t("de-DE", "user.profile.tabs.badges.beta")).toBe("Beta");
    expect(t("fr-FR", "followers.modal.title")).toBe(
      t("en-US", "followers.modal.title")
    );
    expect(
      t("de-DE", "followers.profile.linkAriaLabel", {
        handle: "alice",
      })
    ).toBe("View alice's profile");
    expect(t("es-ES", "user.collected.networkCards.empty")).toBe(
      t("en-US", "user.collected.networkCards.empty")
    );
    expect(
      t("fr-FR", "theMemes.detail.live.rank", {
        rank: "1",
        total: "100",
      })
    ).toBe("Rank 1/100");
    expect(t("de-DE", "theMemes.detail.activity.region")).toBe(
      t("en-US", "theMemes.detail.activity.region")
    );
    expect(
      t("es-ES", "theMemes.detail.activity.table.caption", { tokenId: 1 })
    ).toBe(
      t("en-US", "theMemes.detail.activity.table.caption", { tokenId: 1 })
    );
    expect(t("de-DE", "theMemes.detail.timeline.region")).toBe(
      t("en-US", "theMemes.detail.timeline.region")
    );
    expect(t("fr-FR", "theMemes.detail.references.rememes.description")).toBe(
      t("en-US", "theMemes.detail.references.rememes.description")
    );
    expect(
      t("es-ES", "theMemes.detail.references.sort.trigger", {
        sort: t("es-ES", "rememes.sort.random"),
      })
    ).toBe(`Sort: ${t("es-ES", "rememes.sort.random")}`);
    expect(t("fr-FR", "theMemes.detail.art.media.fullscreen")).toBe(
      t("en-US", "theMemes.detail.art.media.fullscreen")
    );
    expect(t("de-DE", "theMemes.detail.art.sections.arweaveLinks")).toBe(
      t("en-US", "theMemes.detail.art.sections.arweaveLinks")
    );
    expect(
      t("es-ES", "theMemes.detail.art.download.downloadingProgress", {
        percentage: formatInteger("es-ES", 50),
      })
    ).toBe(
      t("en-US", "theMemes.detail.art.download.downloadingProgress", {
        percentage: formatInteger("en-US", 50),
      })
    );
    expect(t("fr-FR", "timeline.links.uriAriaLabel")).toBe(
      t("en-US", "timeline.links.uriAriaLabel")
    );
    expect(t("de-DE", "memeCalendar.periods.positionLabel")).toBe(
      t("en-US", "memeCalendar.periods.positionLabel")
    );
    expect(
      t("fr-FR", "memeCalendar.periods.seasonLinkAriaLabel", {
        season: 1,
      })
    ).toBe(
      t("en-US", "memeCalendar.periods.seasonLinkAriaLabel", {
        season: 1,
      })
    );
    expect(t("es-ES", "memeCalendar.timezone.showLocal")).toBe(
      t("en-US", "memeCalendar.timezone.showLocal")
    );
    expect(
      t("de-DE", "memeCalendar.overview.upcoming.currentSeason", {
        season: 14,
      })
    ).toBe(
      t("en-US", "memeCalendar.overview.upcoming.currentSeason", {
        season: 14,
      })
    );
    expect(t("fr-FR", "memeCalendar.invites.addToCalendar")).toBe(
      t("en-US", "memeCalendar.invites.addToCalendar")
    );
    expect(t("es-ES", "memeCalendar.overview.upcoming.mintTime")).toBe(
      t("en-US", "memeCalendar.overview.upcoming.mintTime")
    );
    expect(t("de-DE", "memeCalendar.grid.previous", { division: "SZN" })).toBe(
      t("en-US", "memeCalendar.grid.previous", { division: "SZN" })
    );
    expect(
      t("fr-FR", "memeCalendar.grid.cardAriaLabel", {
        title: "SZN #14",
        range: "Jan 2026 - Mar 2026",
        mints: "Memes #123 - #456",
      })
    ).toBe(
      t("en-US", "memeCalendar.grid.cardAriaLabel", {
        title: "SZN #14",
        range: "Jan 2026 - Mar 2026",
        mints: "Memes #123 - #456",
      })
    );
    const timelineMediaParams = {
      label: t("en-US", "timeline.fields.addedImage"),
    };
    expect(t("es-ES", "timeline.media.imageAlt", timelineMediaParams)).toBe(
      t("en-US", "timeline.media.imageAlt", timelineMediaParams)
    );
    expect(
      t("de-DE", "rememes.detail.documentTitle", {
        name: "Meme",
      })
    ).toBe("Meme | ReMemes");
    expect(
      t("fr-FR", "memeLab.detail.heading.ariaLabel", {
        tokenId: 1,
        name: "Meme Lab Card",
      })
    ).toBe("Meme Lab Card 1 - Meme Lab Card");
    const distributionHeadingParams = {
      collection: "Meme Lab",
      tokenId: 1,
    };
    expect(t("de-DE", "distribution.heading", distributionHeadingParams)).toBe(
      t("en-US", "distribution.heading", distributionHeadingParams)
    );
    const distributionPhotoParams = {
      collection: "The Memes",
      tokenId: 2,
      photoNumber: 3,
    };
    expect(t("es-ES", "distribution.photos.alt", distributionPhotoParams)).toBe(
      t("en-US", "distribution.photos.alt", distributionPhotoParams)
    );
  });

  it("backs NextGen navigation and home copy with source-locale fallbacks", () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(t(locale, "nextgen.navigation.featured")).toBe("Featured");
      expect(t(locale, "nextgen.navigation.sectionsAriaLabel")).toBe(
        "NextGen sections"
      );
      expect(
        t(locale, "nextgen.home.exploreNamedCollection", {
          collectionName: "Pebbles",
        })
      ).toBe("Explore Pebbles");
    }
  });

  it("falls back consistently for wave voter connect copy", () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(t(locale, "waves.sidebar.rightPanel.voters.connectTitle")).toBe(
        t(DEFAULT_LOCALE, "waves.sidebar.rightPanel.voters.connectTitle")
      );
      expect(
        t(locale, "waves.sidebar.rightPanel.voters.connectDescription")
      ).toBe(
        t(DEFAULT_LOCALE, "waves.sidebar.rightPanel.voters.connectDescription")
      );
    }
  });

  it("formats locale-sensitive values through Intl helpers", () => {
    expect(formatNumber("de-DE", 1234.5, { maximumFractionDigits: 1 })).toBe(
      "1.234,5"
    );
    // An instant renders in the runtime zone unless one is given, so name UTC
    // to keep the expected day the same in every zone the suite runs in.
    expect(
      formatDate("en-GB", new Date("2024-01-02T00:00:00.000Z"), {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    ).toBe("2 Jan 2024");
    expect(formatDate("en-GB", "2024-01-02")).toBe("2 Jan 2024");
    expect(formatRelativeTime("en-US", -1, "day")).toBe("yesterday");
    expect(compareLocalized("en-US", "2", "10")).toBeLessThan(0);
    const sampleTime = new Date("2024-01-02T13:05:00.000Z");
    expect(formatTime("en-US", sampleTime)).toMatch(/AM|PM/);
    expect(formatTime("de-DE", sampleTime)).toMatch(/^\d{2}:\d{2}$/);
    expect(formatTime("en-US", Number.NaN)).toBe("");
    expect(formatTime("en-US", null)).toBe("");
  });

  it("formats exact decimal strings without losing digits", () => {
    expect(
      formatDecimalString("en-US", "12345678901234567890.000000000000000001")
    ).toBe("12,345,678,901,234,567,890.000000000000000001");
    expect(formatDecimalString("de-DE", "-0.000000000000000001")).toBe(
      "-0,000000000000000001"
    );
    expect(formatDecimalString("en-US", "+0")).toBe("+0");
    expect(formatDecimalString("en-US", null)).toBe("—");
  });

  it("backs title-context copy with messages and locale-formatted counts", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const count = formatInteger(locale, 1234);
      expect(t(locale, "titleContext.routes.messages")).toBe(
        "Messages | Brain"
      );
      expect(
        t(locale, "titleContext.wave.newMessages.other", {
          count,
          waveName: "Wave One",
        })
      ).toBe(`(${count} new messages) Wave One | Brain`);
      expect(
        t(locale, "titleContext.notifications.other", {
          count,
          title: t(locale, "titleContext.routes.waves"),
        })
      ).toBe(`(${count} notifications) Waves | Brain`);
    }
    expect(
      t("en-US", "titleContext.wave.newMessages.one", {
        count: formatInteger("en-US", 1),
        waveName: "Wave One",
      })
    ).toBe("(1 new message) Wave One | Brain");
    expect(
      t("en-US", "titleContext.notifications.one", {
        count: formatInteger("en-US", 1),
        title: "Waves | Brain",
      })
    ).toBe("(1 notification) Waves | Brain");
  });

  it("translates the wave drop copy action messages", () => {
    expect(t("en-US", "waves.drop.actions.copyFailed")).toBe("Copy failed");
    expect(t("en-GB", "waves.drop.actions.copyFailed")).toBe("Copy failed");
    expect(t("fr-FR", "waves.drop.actions.copyFailed")).toBe(
      "Échec de la copie"
    );
    expect(t("es-ES", "waves.drop.actions.copyFailed")).toBe(
      "No se pudo copiar"
    );
    expect(t("de-DE", "waves.drop.actions.copyFailed")).toBe(
      "Kopieren fehlgeschlagen"
    );
  });

  it.each(WAVE_POSTING_LABELS)(
    "translates the Wave posting label for %s",
    (locale, expected) => {
      expect(t(locale, "waves.header.postLabel.inProgress")).toBe(expected);
    }
  );

  it("backs curation removal controls with source-locale fallbacks", () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(t(locale, "waves.myStream.curation.remove")).toBe("Remove");
      expect(t(locale, "waves.myStream.curation.removing")).toBe("Removing");
      expect(t(locale, "waves.myStream.curation.removeAriaLabel")).toBe(
        "Remove drop from this curation"
      );
      expect(t(locale, "waves.myStream.curation.removingAriaLabel")).toBe(
        "Removing drop from this curation"
      );
      expect(t(locale, "waves.myStream.curation.removeTitle")).toBe(
        "Remove from curation"
      );
    }
  });

  it("translates the chronological Profile Wave feed framing", () => {
    for (const messages of PROFILE_WAVE_FEED_DICTIONARIES) {
      for (const key of PROFILE_WAVE_FEED_MESSAGE_KEYS) {
        expect(messages[key]).toEqual(expect.any(String));
        expect(messages[key]).not.toBe("");
      }
    }

    expect(t("en-US", "waves.profileFeed.title")).toBe(
      "Latest From Profile Waves"
    );
    expect(t("en-US", "waves.profileFeed.description")).toBe(
      "See what the community is sharing in Profile Waves."
    );
    expect(t("en-US", "waves.profileFeed.errorTitle")).toBe(
      "Couldn’t load profile posts"
    );
    expect(t("en-US", "waves.profileFeed.errorDescription")).toBe(
      "Refresh this view to try again."
    );
    expect(t("en-US", "waves.profileFeed.emptyTitle")).toBe(
      "No profile posts yet"
    );
    expect(t("en-US", "waves.profileFeed.emptyDescription")).toBe(
      "New posts from members’ Profile Waves will appear here."
    );

    expect(t("fr-FR", "waves.profileFeed.title")).toBe(
      "Dernières publications des Profile Waves"
    );
    expect(t("es-ES", "waves.profileFeed.title")).toBe(
      "Últimas publicaciones de Profile Waves"
    );
    expect(t("de-DE", "waves.profileFeed.title")).toBe(
      "Neueste Beiträge aus Profile Waves"
    );
  });

  it.each([
    "de-DE",
    "es-ES",
    "fr-FR",
    "pt-BR",
    "en-GB",
    "zh-Hans",
    "zh-Hant",
    "ja-JP",
    "ko-KR",
    "tr-TR",
    "ru-RU",
  ] as const)(
    "preserves the shared search keys and parameters in %s",
    (locale) => {
      const messages = getLocaleDictionary(locale);
      const keys = Object.keys(searchSource) as (keyof typeof searchSource)[];
      const params = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

      for (const key of keys) {
        const template = t(locale, key);
        expect(template.trim()).not.toBe("");
        expect(params(template)).toEqual(params(searchSource[key]));
        // British English deliberately inherits most of the source catalog.
        if (locale === "en-GB") {
          expect(template).toBe(messages?.[key] ?? searchSource[key]);
        } else {
          expect(messages?.[key]).toBe(template);
        }
      }
    }
  );

  it("keeps shared search control copy namespaced", () => {
    expect(EN_US_MESSAGES["headerSearch.clear"]).toBe("Clear search");
    expect(EN_US_MESSAGES["headerSearch.clearShort"]).toBe("Clear");
    expect(EN_US_MESSAGES["headerSearch.close"]).toBe("Close search");
    expect(EN_US_MESSAGES["waves.drops.searchModal.clear"]).toBe(
      "Clear search"
    );
    expect(EN_US_MESSAGES["waves.drops.searchModal.clearShort"]).toBe("Clear");
    expect(EN_US_MESSAGES["waves.drops.searchModal.close"]).toBe(
      "Close search"
    );
    expect(EN_US_MESSAGES).not.toHaveProperty("clear");
    expect(EN_US_MESSAGES).not.toHaveProperty("clearShort");
    expect(EN_US_MESSAGES).not.toHaveProperty("close");
  });

  it("keeps file-kind labels distinguishable within each locale", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const labels = FILE_KIND_MESSAGE_KEYS.map((key) =>
        t(locale, key).toLocaleLowerCase(locale)
      );
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});

describe("historical vote details localization", () => {
  it.each(SUPPORTED_LOCALES)(
    "keeps the explanation and tab label consistent in %s",
    (locale) => {
      const label = t(locale, "waves.voteDetails.logs.tab");
      expect(
        t(locale, "waves.voteDetails.voters.unavailableExplanation", {
          voteLogTab: label,
        })
      ).toContain(`Open ${label}`);
      expect(t(locale, "waves.voteDetails.voters.unavailable")).toBe(
        "Voters unavailable"
      );
    }
  );

  it("normalizes plural locales and falls back for unsupported input", () => {
    expect(selectPluralCategory("FR-fr", 0)).toBe("one");
    expect(selectPluralCategory("unsupported", 0)).toBe("other");
    expect(selectPluralCategory(null, 1)).toBe("one");
    expect(selectPluralCategory("en-US", Number.NaN)).toBe("other");
  });
});
