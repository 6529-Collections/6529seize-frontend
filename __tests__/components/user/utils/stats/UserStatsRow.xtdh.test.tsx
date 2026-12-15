import { render, screen } from "@testing-library/react";
import UserStatsRow, {
  UserStatsRowSize,
} from "@/components/user/utils/stats/UserStatsRow";

describe("UserStatsRow and xTDH", () => {
  it("shows the xTDH figure as plain text when given one, even 0", () => {
    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={0}
        xtdh={0}
        xtdh_rate={0}
        cic={7}
        rep={8}
        followersCount={9}
        size={UserStatsRowSize.SMALL}
      />
    );
    expect(screen.getByText("xTDH")).toBeInTheDocument();
    expect(screen.getByText("xTDH").closest("a")).toBeNull();
  });

  it("leaves the xTDH figure and link out when given no xTDH", () => {
    render(
      <UserStatsRow
        handle="bob"
        tdh={1234}
        tdh_rate={0}
        cic={7}
        rep={8}
        followersCount={9}
        size={UserStatsRowSize.SMALL}
      />
    );
    expect(screen.queryByText("xTDH")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /xTDH/ })
    ).not.toBeInTheDocument();
    for (const label of ["TDH", "NIC", "Rep", "Followers"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});
