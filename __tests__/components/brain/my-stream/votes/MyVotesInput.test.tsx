import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { MyVotesInput } from "@/components/brain/my-stream/votes/MyVotesInput";
import { parseMyVotesDraft } from "@/components/brain/my-stream/votes/myVotesDraft";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { formatInteger } from "@/i18n/format";
import { MESSAGE_LOCALES } from "@/i18n/locales";

function Input({
  failed = false,
  initial = 13202,
  busy = false,
  alwaysShowHelper = false,
  onSave,
}: {
  readonly failed?: boolean;
  readonly initial?: number;
  readonly busy?: boolean;
  readonly alwaysShowHelper?: boolean;
  readonly onSave?: () => void;
}) {
  const [value, setValue] = useState(String(initial));
  const [current, setCurrent] = useState(initial);
  const valid = /^-?\d+$/.test(value) && Math.abs(Number(value)) <= 20000;
  return (
    <MyVotesInput
      mobile={!alwaysShowHelper}
      alwaysShowHelper={alwaysShowHelper}
      id="vote"
      label="Your vote"
      value={value}
      currentVote={current}
      unit="TDH"
      min={-20000}
      valid={valid}
      busy={busy}
      disabled={false}
      helperText="Enter a whole number between -20,000 and 20,000."
      error={failed ? "Please try again." : null}
      saveLabel="Save vote"
      explainLabel="Explain vote"
      explainDescription="Post a public reply about your saved vote."
      canExplain
      onChange={setValue}
      onSubmit={() => {
        if (!failed) {
          setCurrent(Number(value));
          onSave?.();
        }
      }}
      onExplain={jest.fn()}
    />
  );
}

it("formats at rest, edits plain digits and only shows Save for a changed number", async () => {
  render(<Input />);
  const input = screen.getByRole("textbox", { name: "Your vote" });
  expect(input).toHaveValue("13,202");
  expect(input).toHaveAttribute("inputmode", "text");
  expect(
    screen.queryByRole("button", { name: "Save vote" })
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/^Enter a whole number/)).not.toBeInTheDocument();
  fireEvent.focus(input);
  expect(input).toHaveValue("13202");
  expect(input).toHaveAccessibleDescription(
    "Enter a whole number between -20,000 and 20,000."
  );
  fireEvent.change(input, { target: { value: "14000" } });
  expect(screen.getByRole("button", { name: "Save vote" })).toBeEnabled();
  fireEvent.change(input, { target: { value: "13202" } });
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument()
  );
  fireEvent.change(input, { target: { value: "-15000" } });
  fireEvent.blur(input);
  expect(input).toHaveValue("-15,000");
  const save = screen.getByRole("button", { name: "Save vote" });
  save.focus();
  fireEvent.click(save);
  expect(input).toHaveFocus();
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument()
  );
});

it.each([
  "۵۰",
  "٥٠",
  "৫০",
  "५०",
  "၅၀",
  "５０",
  "੫੦",
  "૫૦",
  "୫୦",
  "௫௦",
  "౫౦",
  "೫೦",
  "൫൦",
  "෫෦",
  "๕๐",
  "໕໐",
  "꧕꧐",
])(
  "accepts %s one digit at a time and preserves the sign and limit",
  (digits) => {
    const save = jest.fn();
    render(<Input onSave={save} />);
    const input = screen.getByRole("textbox", { name: "Your vote" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.change(input, { target: { value: digits[0] } });
    expect(input).toHaveValue("5");
    fireEvent.change(input, { target: { value: `5${digits[1]}` } });
    expect(input).toHaveValue("50");
    fireEvent.change(input, { target: { value: `-${digits}` } });
    expect(input).toHaveValue("-50");
    expect(screen.getByRole("button", { name: "Save vote" })).toBeEnabled();
    fireEvent.change(input, { target: { value: `-${digits}000` } });
    expect(input).toHaveValue("-50000");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Save vote" })).toBeDisabled();
    fireEvent.submit(input.closest("form")!);
    expect(save).not.toHaveBeenCalled();
  }
);

it("accepts a Persian vote as displayed and keeps its sign while editing", () => {
  render(
    <RouteLanguageContext.Provider value="fa-IR">
      <Input initial={-1234} />
    </RouteLanguageContext.Provider>
  );
  const input = screen.getByRole("textbox", { name: "Your vote" });
  const displayed = formatInteger("fa-IR", -1234);
  expect(input).toHaveValue(displayed);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "" } });
  fireEvent.change(input, { target: { value: displayed } });
  expect(input).toHaveValue("-1234");
  expect(
    screen.queryByRole("button", { name: "Save vote" })
  ).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: "۵۰" } });
  expect(input).toHaveValue("50");
  fireEvent.blur(input);
  expect(input).toHaveValue("۵۰");
});

it.each(MESSAGE_LOCALES)("accepts exact displayed votes in %s", (locale) => {
  for (const vote of [-1234567, -50, 0, 1234, Number.MAX_SAFE_INTEGER]) {
    expect(parseMyVotesDraft(locale, formatInteger(locale, vote))).toBe(
      String(vote)
    );
  }
});

it("trims around a pasted amount but validates separators inside it", () => {
  expect(parseMyVotesDraft("en-US", "  50  ")).toBe("50");
  expect(parseMyVotesDraft("en-US", "\t-1,234 ")).toBe("-1234");
  expect(parseMyVotesDraft("fa-IR", " \u200e−۱٬۲۳۴ ")).toBe("-1234");
  const arabic = formatInteger("ar", -1234);
  expect(parseMyVotesDraft("ar", ` ${arabic} `)).toBe("-1234");
  expect(parseMyVotesDraft("ar", " -١٫٥ ")).toBeNull();
  expect(parseMyVotesDraft("en-US", " 1, 234 ")).toBeNull();
  expect(parseMyVotesDraft("fr-FR", " 12\u202f34 ")).toBeNull();
});

it("preserves pasted digits and rejects partial or ambiguous amounts", () => {
  expect(parseMyVotesDraft("fa-IR", "۱٬۲۳۴")).toBe("1234");
  expect(parseMyVotesDraft("ja-JP", "－５０")).toBe("-50");
  expect(parseMyVotesDraft("zh-Hans", "５０．５")).toBeNull();
  expect(parseMyVotesDraft("fa-IR", "−۰۰۵۰")).toBe("-0050");
  expect(parseMyVotesDraft("bn-BD", "১২,৩৪,৫৬৭")).toBe("1234567");
  expect(parseMyVotesDraft("en-US", "9007199254740993")).toBe(
    "9007199254740993"
  );
  expect(parseMyVotesDraft("fa-IR", "۱۲٬۳۴")).toBeNull();
  expect(parseMyVotesDraft("fa-IR", "۱٫۵")).toBeNull();
  expect(parseMyVotesDraft("de-DE", "1,234")).toBeNull();
  expect(parseMyVotesDraft("en-US", "1,23,456")).toBeNull();
  expect(parseMyVotesDraft("bn-BD", "১২৩,৪৫৬")).toBeNull();
  expect(parseMyVotesDraft("en-US", "9,007,199,254,740,993")).toBeNull();
});

it("keeps the last draft when an edit contains unexpected characters", () => {
  render(<Input />);
  const input = screen.getByRole("textbox", { name: "Your vote" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "1,234" } });
  for (const value of ["1,5", "1,,234", "1,2a3", "۵۰e2", "--50", "۵\u200f۰"]) {
    fireEvent.change(input, { target: { value } });
    expect(input).toHaveValue("1234");
  }
});

it("keeps desktop range help visible before, during and after editing", () => {
  render(<Input alwaysShowHelper />);
  const input = screen.getByRole("textbox", { name: "Your vote" });
  const helper = screen.getByText(/^Enter a whole number/);
  expect(helper).toBeVisible();
  fireEvent.focus(input);
  expect(helper).toBeVisible();
  fireEvent.change(input, { target: { value: "14000" } });
  fireEvent.blur(input);
  expect(helper).toBeVisible();
  expect(input).toHaveAccessibleDescription(helper.textContent!);
});

it.each([
  { initial: 5, draft: "0005" },
  { initial: 0, draft: "-0" },
])(
  "treats normalized $draft as unchanged and blocks repeated submissions",
  async ({ initial, draft }) => {
    const save = jest.fn();
    const { rerender } = render(<Input initial={initial} onSave={save} />);
    const input = screen.getByRole("textbox", { name: "Your vote" });
    const form = input.closest("form")!;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: draft } });
    expect(
      screen.queryByRole("button", { name: "Save vote" })
    ).not.toBeInTheDocument();
    fireEvent.submit(form);
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "40" } });
    rerender(<Input initial={initial} onSave={save} busy />);
    fireEvent.submit(form);
    expect(save).not.toHaveBeenCalled();
    rerender(<Input initial={initial} onSave={save} />);
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(save).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Save vote" })
      ).not.toBeInTheDocument()
    );
  }
);

it("preserves a minus draft, rejects nonintegers and retains visible error help after blur", () => {
  render(<Input failed />);
  const input = screen.getByRole("textbox", { name: "Your vote" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "-" } });
  expect(input).toHaveValue("-");
  fireEvent.change(input, { target: { value: "1.5" } });
  expect(input).toHaveValue("-");
  fireEvent.change(input, { target: { value: "21000" } });
  fireEvent.blur(input);
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("button", { name: "Save vote" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("Please try again.");
  expect(screen.getByText(/^Enter a whole number/)).toBeVisible();
});
