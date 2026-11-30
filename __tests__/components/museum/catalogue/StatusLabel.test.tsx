import { render, screen } from "@testing-library/react";
import {
  StatusLabel,
  statusWord,
} from "@/components/museum/catalogue/StatusLabel";

describe("StatusLabel", () => {
  it.each([
    ["inCollection", "In the Collection"],
    ["coming", "Coming"],
    ["proposed", "Proposed"],
    ["adopted", "Adopted"],
    ["notAdopted", "Not adopted"],
    ["open", "Open"],
  ] as const)("shows %s as the one word %s", (status, word) => {
    expect(statusWord(status)).toBe(word);
    const { unmount } = render(<StatusLabel status={status} />);
    expect(screen.getByText(word)).toHaveAttribute("data-status", status);
    unmount();
  });
});
