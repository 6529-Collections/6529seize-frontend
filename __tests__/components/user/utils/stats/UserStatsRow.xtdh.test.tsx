import { render, screen } from "@testing-library/react";
import UserStatsRow, {
  UserStatsRowSize,
} from "@/components/user/utils/stats/UserStatsRow";

describe("UserStatsRow without xTDH", () => {
  it("leaves the xTDH figure and link out and keeps the others", () => {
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
        size={UserStatsRowSize.SMALL}
        showXtdh={false}
      />
    );
    expect(screen.queryByText("xTDH")).not.toBeInTheDocument();
    expect(screen.queryByText("56")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /xTDH/ })
    ).not.toBeInTheDocument();
    for (const label of ["TDH", "NIC", "Rep", "Followers"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});
