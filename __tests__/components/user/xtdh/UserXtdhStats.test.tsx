import { render, screen } from "@testing-library/react";
import { UserXtdhStats } from "@/components/user/xtdh/UserXtdhStats";

describe("UserXtdhStats", () => {
  it("shows the rates without a shortcut to make a grant", () => {
    render(
      <UserXtdhStats generationRate={100} incomingRate={20} unusedRate={30} />
    );
    // Outbound is generation minus unused; net adds inbound and takes
    // outbound away: 100 + 20 - 70.
    expect(screen.getByText("Generating").parentElement).toHaveTextContent(
      "Generating100/day"
    );
    expect(screen.getByText("Inbound").parentElement).toHaveTextContent(
      "Inbound20/day"
    );
    expect(screen.getByText("Outbound").parentElement).toHaveTextContent(
      "Outbound70/day"
    );
    expect(screen.getByText("Net").parentElement).toHaveTextContent(
      "Net50/day"
    );
    expect(
      screen.getByRole("progressbar", { name: "Granted Rate" })
    ).toHaveAttribute("aria-valuetext", "70 / 100 xTDH");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
