import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CollectMarketButton from "@/components/collect/CollectMarketButton";

it("keeps the full German label and keyboard action when space is limited", async () => {
  const user = userEvent.setup();
  const onClick = jest.fn();
  render(<CollectMarketButton locale="de-DE" onClick={onClick} />);
  const button = screen.getByRole("button", {
    name: "Angebote & Kaufangebote anzeigen",
  });
  expect(button).toHaveClass("tw-max-w-full", "!tw-whitespace-normal");
  await user.tab();
  expect(button).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(onClick).toHaveBeenCalledTimes(1);
});
