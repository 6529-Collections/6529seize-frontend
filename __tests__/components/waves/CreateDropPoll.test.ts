import CreateDropPoll, {
  createDefaultDropPollDraft,
  validateCreateDropPollDraft,
} from "@/components/waves/CreateDropPoll";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

let mockChainPolls = false;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  ...jest.requireActual("@/hooks/useWavesMovePhase"),
  useChainPollsActive: () => mockChainPolls,
}));

afterEach(() => {
  mockChainPolls = false;
});

describe("CreateDropPoll helpers", () => {
  it("creates a runtime JSON array for poll options", () => {
    const draft = {
      ...createDefaultDropPollDraft(),
      options: ["First", "Second"],
      closingTime: new Date(Date.now() + 60_000).toISOString(),
    };

    const result = validateCreateDropPollDraft(draft);

    expect(result.error).toBeNull();
    expect(Array.isArray(result.request?.options)).toBe(true);
    expect(result.request?.options).toEqual(["First", "Second"]);
    expect(result.request?.anonymous).toBe(false);
    expect(result.request?.only_droppers_can_respond).toBe(false);
  });

  it("includes the anonymous setting in the request", () => {
    const draft = {
      ...createDefaultDropPollDraft(),
      anonymous: true,
      options: ["First", "Second"],
      closingTime: new Date(Date.now() + 60_000).toISOString(),
    };

    const result = validateCreateDropPollDraft(draft);

    expect(result.error).toBeNull();
    expect(result.request?.anonymous).toBe(true);
  });

  it("includes the responder scope setting in the request", () => {
    const draft = {
      ...createDefaultDropPollDraft(),
      onlyDroppersCanRespond: true,
      options: ["First", "Second"],
      closingTime: new Date(Date.now() + 60_000).toISOString(),
    };

    const result = validateCreateDropPollDraft(draft);

    expect(result.error).toBeNull();
    expect(result.request?.only_droppers_can_respond).toBe(true);
  });

  it("keeps focus in the options when a keyboard user adds or removes one", async () => {
    const user = userEvent.setup();
    function Poll() {
      const [draft, onChange] = React.useState(createDefaultDropPollDraft);
      return React.createElement(CreateDropPoll, {
        draft,
        disabled: false,
        validationError: null,
        onChange,
        onRemove: jest.fn(),
      });
    }
    render(React.createElement(Poll));

    screen.getByRole("button", { name: "Add option" }).focus();
    await user.keyboard("{Enter}");
    const third = screen.getByRole("textbox", { name: "Poll option 3" });
    expect(third).toHaveFocus();
    await user.keyboard("Third");

    screen.getByRole("button", { name: "Remove option 2" }).focus();
    await user.keyboard(" ");
    expect(third).toHaveFocus();
    expect(third).toHaveAccessibleName("Poll option 2");
    expect(third).toHaveValue("Third");

    screen.getByRole("button", { name: "Add option" }).focus();
    await user.keyboard("{Enter}");
    await user.tab();
    expect(
      screen.getByRole("button", { name: "Remove option 3" })
    ).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(third).toHaveFocus();
  });

  it("lets the creator toggle anonymous polls", async () => {
    const draft = {
      ...createDefaultDropPollDraft(),
      options: ["First", "Second"],
    };
    const onChange = jest.fn();

    render(
      React.createElement(CreateDropPoll, {
        draft,
        disabled: false,
        validationError: null,
        onChange,
        onRemove: jest.fn(),
      })
    );

    await userEvent.click(
      screen.getByRole("checkbox", { name: "Anonymous poll" })
    );

    expect(onChange).toHaveBeenCalledWith({
      ...draft,
      anonymous: true,
    });
  });

  it("lets the creator limit responses to chat-eligible users", async () => {
    const draft = {
      ...createDefaultDropPollDraft(),
      options: ["First", "Second"],
    };
    const onChange = jest.fn();

    render(
      React.createElement(CreateDropPoll, {
        draft,
        disabled: false,
        validationError: null,
        onChange,
        onRemove: jest.fn(),
      })
    );

    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "Only people who can chat can respond",
      })
    );

    expect(onChange).toHaveBeenCalledWith({
      ...draft,
      onlyDroppersCanRespond: true,
    });
  });

  it("keeps a poll made on the 6529 Network within its bounds, and says its answers are public", () => {
    mockChainPolls = true;
    const DAY = 24 * 60 * 60 * 1000;
    const before = Date.now();
    render(
      React.createElement(CreateDropPoll, {
        draft: {
          ...createDefaultDropPollDraft(),
          options: Array.from({ length: 32 }, (_, index) => `Choice ${index}`),
        },
        disabled: false,
        validationError: null,
        onChange: jest.fn(),
        onRemove: jest.fn(),
      })
    );

    expect(screen.getByRole("button", { name: "Add option" })).toBeDisabled();
    expect(
      screen.getByText(/wallet signature and a 6529 Network fee/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Answers are public on the 6529 Network. This option hides who answered, but only on 6529.io."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Anonymous poll" })
    ).toHaveAccessibleDescription(
      "Answers are public on the 6529 Network. This option hides who answered, but only on 6529.io."
    );
    const closing = screen.getByLabelText("Closing time", {
      selector: "input",
    });
    const local = (value: string) => new Date(value).getTime();
    const minimum = local(closing.getAttribute("min") ?? "");
    const maximum = local(closing.getAttribute("max") ?? "");
    // datetime-local is to the minute; its earliest choice is still at
    // least 10 minutes away.
    expect(minimum).toBeGreaterThanOrEqual(before + 10 * 60 * 1000);
    expect(minimum).toBeLessThanOrEqual(Date.now() + 11 * 60 * 1000);
    expect(maximum).toBeGreaterThan(before + 30 * DAY - 2 * 60 * 1000);
    expect(maximum).toBeLessThanOrEqual(Date.now() + 30 * DAY);
  });

  it("leaves a poll made on 6529.io as it was", () => {
    render(
      React.createElement(CreateDropPoll, {
        draft: {
          ...createDefaultDropPollDraft(),
          options: Array.from({ length: 32 }, (_, index) => `Choice ${index}`),
        },
        disabled: false,
        validationError: null,
        onChange: jest.fn(),
        onRemove: jest.fn(),
      })
    );

    expect(screen.getByRole("button", { name: "Add option" })).toBeEnabled();
    expect(
      screen.getByRole("checkbox", { name: "Anonymous poll" })
    ).not.toHaveAttribute("aria-describedby");
    expect(
      screen.queryByText(/wallet signature and a 6529 Network fee/)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Answers are public on the 6529 Network/)
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText("Closing time", { selector: "input" })
    ).not.toHaveAttribute("max");
  });

  it("rejects duplicate options", () => {
    const draft = {
      ...createDefaultDropPollDraft(),
      options: ["First", " first "],
      closingTime: new Date(Date.now() + 60_000).toISOString(),
    };

    const result = validateCreateDropPollDraft(draft);

    expect(result.request).toBeNull();
    expect(result.error).toBe("Poll options must be unique.");
  });
});
