import { t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";

import UserStatsRow, {
  UserStatsRowSize,
} from "@/components/user/utils/stats/UserStatsRow";
import { weekdayDateNames } from "@/lib/identity-page/weekdayDate";

describe("UserStatsRow", () => {
  it("only marks TDH and Rep in the profile header", () => {
    const stats = {
      handle: "bob",
      tdh: 1234,
      tdh_rate: 0,
      rep: 567,
      cic: 89,
      followersCount: 1,
    };
    const { rerender } = render(<UserStatsRow {...stats} profileHeader />);
    const dot = (label: string) =>
      screen.getByText(label).querySelector('[aria-hidden="true"]');
    expect(dot("TDH")).toBeInTheDocument();
    expect(dot("Rep")).toBeInTheDocument();
    expect(dot("NIC")).toBeNull();
    rerender(<UserStatsRow {...stats} />);
    expect(dot("TDH")).toBeNull();
    expect(dot("Rep")).toBeNull();
  });

  it("formats French follower and rater counts with the active locale", () => {
    render(
      <UserStatsRow
        locale="fr-FR"
        handle="bob"
        tdh={1234}
        tdh_rate={0}
        cic={2818500}
        rep={4952507}
        followersCount={1284}
        raters={{ nic: 141, rep: 1 }}
      />
    );
    expect(
      screen.getByText("de la part de 141 évaluateurs")
    ).toBeInTheDocument();
    expect(screen.getByText("de la part de 1 évaluateur")).toBeInTheDocument();
    expect(screen.getByText("Abonnés")).toBeInTheDocument();
    expect(screen.getByText("1 284")).toBeInTheDocument();
  });

  it("keeps the dated TDH gain and each rater count with its number in the mobile header", () => {
    const { container } = render(
      <UserStatsRow
        profileHeader
        summary
        handle="bob"
        tdh={36832}
        tdh_rate={40}
        tdhDay="Tue 29 Dec"
        cic={56351}
        rep={527182}
        followersCount={110}
        raters={{ nic: 5, rep: 19 }}
      />
    );
    expect(container.querySelector("[data-tdh-day]")).toHaveTextContent(
      "36,832 TDH+40 on Tue 29 Dec"
    );
    expect(container.querySelector('[data-raters="rep"]')).toHaveTextContent(
      "527,182 Repfrom 19 raters"
    );
    expect(container.querySelector('[data-raters="nic"]')).toHaveTextContent(
      "56,351 NICfrom 5 raters"
    );
    expect(screen.getByText("TDH").closest("a")).toHaveAttribute(
      "href",
      "/bob/collected"
    );
    expect(screen.getByText("Rep").closest("a")).toHaveAttribute(
      "href",
      "/bob"
    );
    expect(screen.getByText("NIC").closest("a")).toHaveAttribute(
      "href",
      "/bob"
    );
  });

  it("shows how many identities rate NIC and Rep under each figure", () => {
    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={0}
        xtdh={0}
        xtdh_rate={0}
        cic={2818500}
        rep={4952507}
        followersCount={1284}
        raters={{ nic: 141, rep: 1 }}
      />
    );

    expect(screen.getByText("from 141 raters")).toBeInTheDocument();
    expect(screen.getByText("from 1 rater")).toBeInTheDocument();
    expect(screen.queryAllByText(/^from /)).toHaveLength(2);
  });

  it("shows TDH's change on the last counted day under the figure", () => {
    const { container } = render(
      <UserStatsRow
        handle="bob"
        tdh={91204330}
        tdh_rate={61420}
        xtdh={0}
        xtdh_rate={0}
        cic={0}
        rep={0}
        followersCount={0}
        tdhDay="Thu 10 Dec"
      />
    );

    expect(screen.getByText("+61,420 on Thu 10 Dec")).toBeInTheDocument();
    expect(container.querySelector("[data-tdh-day]")).toHaveTextContent(
      "91,204,330 TDH+61,420 on Thu 10 Dec"
    );
    expect(screen.queryByText("+61,420")).not.toBeInTheDocument();
  });

  /** How many text nodes an element holds, at any depth. */
  const textNodesIn = (element: Element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let count = 0;
    while (walker.nextNode()) count += 1;
    return count;
  };

  // Where the chain may name the day: the change sits under the figure
  // from the start, beside an unseen copy that holds the widest day's room.
  const tdhItem = (tdhDay: string | null) => {
    const { container, unmount } = render(
      <UserStatsRow
        handle="bob"
        tdh={91204330}
        tdh_rate={61420}
        xtdh={0}
        xtdh_rate={0}
        cic={0}
        rep={0}
        followersCount={0}
        tdhDay={tdhDay}
        tdhDayNames={weekdayDateNames("en-US")}
      />
    );
    const item = container.querySelector("[data-tdh-day]");
    const room = item?.querySelector("[data-tdh-day-room]");
    const shown = room?.parentElement?.firstElementChild;
    const found = {
      item: !!item,
      link: item?.firstElementChild?.textContent,
      shown: shown?.textContent,
      shownClass: shown?.getAttribute("class") ?? "",
      text: item?.textContent,
      // The room's words in order, as its data attributes give them.
      room: [...(room?.querySelectorAll("[data-word]") ?? [])]
        .map((word) => word.getAttribute("data-word"))
        .join(""),
      roomTextNodes: room ? textNodesIn(room) : -1,
      wordClasses: [...(room?.querySelectorAll("[data-word]") ?? [])].map(
        (word) => word.getAttribute("class") ?? ""
      ),
      roomClass: room?.getAttribute("class") ?? "",
      roomHidden: room?.getAttribute("aria-hidden"),
      roomCells: [...(room?.querySelectorAll(".tw-inline-grid") ?? [])].map(
        (cell) =>
          [...cell.children].map((word) => word.getAttribute("data-word"))
      ),
    };
    unmount();
    return found;
  };

  it("puts TDH's change under the figure before the day comes, holding the day's room", () => {
    const before = tdhItem(null);
    expect(before.item).toBe(true);
    expect(before.link).toBe("91,204,330 TDH");
    expect(before.shown).toBe("+61,420");
    expect(before.roomHidden).toBe("true");
    expect(before.roomClass).toContain("tw-invisible");
    for (const className of [
      "tw-col-start-1",
      "tw-row-start-1",
      "tw-proportional-nums",
    ]) {
      expect(before.roomClass).toContain(className);
      expect(before.shownClass).toContain(className);
    }
    // Every weekday in one cell and every month in another, around a
    // two-digit day.
    expect(before.roomCells).toEqual([
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ],
    ]);
    expect(before.room).toBe(
      "+61,420 on SunMonTueWedThuFriSat 28 JanFebMarAprMayJunJulAugSepOctNovDec"
    );
    // The room's words are drawn from their attributes, not held as text:
    // the item's text is the figure and the change alone.
    expect(before.roomTextNodes).toBe(0);
    expect(before.wordClasses.length).toBeGreaterThan(0);
    // Each word is drawn in the line, not placed absolutely as the site's
    // styles place every ::before, so it takes its room.
    for (const wordClass of before.wordClasses) {
      expect(wordClass).toContain("[&::before]:[content:attr(data-word)]");
      expect(wordClass).toContain("[&::before]:tw-static");
      expect(wordClass).not.toContain("tw-content-");
    }
    expect(before.text).toBe("91,204,330 TDH+61,420");
  });

  it("keeps the day's room the same once the day comes", () => {
    const before = tdhItem(null);
    const after = tdhItem("Thu 10 Dec");
    expect(after.shown).toBe("+61,420 on Thu 10 Dec");
    expect(after.link).toBe(before.link);
    expect(after.room).toBe(before.room);
    expect(after.roomCells).toEqual(before.roomCells);
    expect(after.roomTextNodes).toBe(0);
    expect(after.text).toBe("91,204,330 TDH+61,420 on Thu 10 Dec");
  });

  it("keeps TDH's change beside the figure where no day can come", () => {
    const { container } = render(
      <UserStatsRow
        handle="bob"
        tdh={91204330}
        tdh_rate={61420}
        xtdh={0}
        xtdh_rate={0}
        cic={0}
        rep={0}
        followersCount={0}
      />
    );
    expect(container.querySelector("[data-tdh-day]")).toBeNull();
    expect(container.querySelector("[data-tdh-day-room]")).toBeNull();
    expect(screen.getByText("+61,420")).toHaveClass("rate");
  });

  it("renders hovercard stat values and labels with the intended typography", () => {
    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={794}
        xtdh={56}
        xtdh_rate={0}
        cic={7}
        rep={8}
        followersCount={9}
        size={UserStatsRowSize.SMALL}
      />
    );

    for (const value of ["1,234", "56", "7", "8", "9"]) {
      expect(screen.getByText(value)).toHaveClass("value");
    }

    for (const label of ["TDH", "xTDH", "NIC", "Rep", "Followers"]) {
      expect(screen.getByText(label)).toHaveClass("label");
    }

    expect(screen.getByText("+794")).toHaveClass("rate");

    expect(
      screen.getByRole("link", {
        name: "View bob's collected TDH: 1,234, +794",
      })
    ).toHaveAttribute("href", "/bob/collected");
    // xTDH has no section on the identity page, so its figure is text.
    expect(screen.getByText("xTDH").closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: /xTDH/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: "View bob's NIC: 7" })
    ).toHaveAttribute("href", "/bob");
    expect(
      screen.getByRole("link", { name: "View bob's Rep: 8" })
    ).toHaveAttribute("href", "/bob");
    expect(
      screen.getByRole("link", {
        name: "View bob's followers: 9 Followers",
      })
    ).toHaveAttribute("href", "/bob");
  });

  it("uses a localized followers button label when followers open a modal", () => {
    const onFollowersClick = jest.fn();

    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={5}
        xtdh={56}
        xtdh_rate={2}
        cic={7}
        rep={8}
        followersCount={1}
        onFollowersClick={onFollowersClick}
      />
    );

    expect(
      screen.getByRole("link", {
        name: "View bob's collected TDH: 1,234, +5",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("+2")).toHaveClass("rate");
    expect(screen.getByText("+2").closest("a")).toBeNull();
    expect(screen.getByText("Follower")).toHaveClass("label");
    expect(
      screen.getByRole("button", {
        name: "Open bob's followers: 1 Follower",
      })
    ).toBeInTheDocument();
  });

  it("treats null follower counts as zero", () => {
    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={0}
        xtdh={56}
        xtdh_rate={0}
        cic={7}
        rep={8}
        followersCount={null}
      />
    );

    expect(
      screen.getByRole("link", {
        name: "View bob's followers: 0 Followers",
      })
    ).toBeInTheDocument();
  });

  it("formats numbers with the provided locale's grouping", () => {
    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={0}
        xtdh={56}
        xtdh_rate={0}
        cic={7}
        rep={8}
        followersCount={9}
        locale="de-DE"
      />
    );

    expect(screen.getByText("1.234")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: t("de-DE", "user.statsRow.links.tdh", {
          handle: "bob",
          value: "1.234",
        }),
      })
    ).toHaveAttribute("href", "/bob/collected");
  });
});
