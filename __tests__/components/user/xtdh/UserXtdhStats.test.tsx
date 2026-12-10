import { render, screen } from "@testing-library/react";
import { UserXtdhStats } from "@/components/user/xtdh/UserXtdhStats";

describe("UserXtdhStats", () => {
  it("shows the rates without a shortcut to make a grant", () => {
    render(
      <UserXtdhStats generationRate={100} incomingRate={20} unusedRate={30} />
    );
    expect(screen.getByText("Outbound")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
