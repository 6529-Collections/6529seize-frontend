import { render, screen } from "@testing-library/react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import MetadataLengthHint from "@/components/waves/memes/submission/ui/MetadataLengthHint";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));
const status = {
  dataKey: "description",
  length: 1008,
  maxLength: 1000,
  warningThreshold: 950,
  remaining: -8,
  isWarning: false,
  isError: true,
};
it("keeps the character count and excess accessible when changing language", () => {
  const { rerender } = render(<MetadataLengthHint status={status} />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "1,008/1,000 characters. 8 over limit."
  );
  jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
  rerender(<MetadataLengthHint status={status} />);
  const feedback = screen.getByRole("alert");
  expect(feedback).toHaveTextContent("1.008");
  expect(feedback).toHaveTextContent("1.000");
  expect(feedback).not.toHaveTextContent("over limit");
  expect(feedback.textContent).not.toMatch(/[{}]/);
  rerender(<MetadataLengthHint />);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
