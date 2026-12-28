import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserSettingsClassification from "@/components/user/settings/UserSettingsClassification";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { CLASSIFICATIONS } from "@/entities/IProfile";

describe("UserSettingsClassification", () => {
  it.each(["trigger", "option"])(
    "dismisses the open list from the %s before Escape reaches the editor",
    async (target) => {
      const user = userEvent.setup();
      const onSelect = jest.fn();
      const onEscape = jest.fn();
      render(
        <div
          role="dialog"
          aria-label="Edit profile"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) onEscape();
          }}
        >
          <UserSettingsClassification
            selected={ApiProfileClassification.Ai}
            onSelect={onSelect}
          />
        </div>
      );
      const toggle = screen.getByRole("button");
      await user.tab();
      await user.keyboard("{Enter}");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      if (target === "option") {
        await user.tab();
        expect(screen.getByRole("list").contains(document.activeElement)).toBe(
          true
        );
      }
      await user.keyboard("{Escape}");
      expect(onEscape).not.toHaveBeenCalled();
      expect(onSelect).not.toHaveBeenCalled();
      expect(toggle).toHaveFocus();
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      await user.keyboard("{Escape}");
      expect(onEscape).toHaveBeenCalledTimes(1);
    }
  );

  it("closes when tabbing out without taking focus back", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Previous</button>
        <UserSettingsClassification
          selected={ApiProfileClassification.Ai}
          onSelect={jest.fn()}
        />
      </>
    );
    const toggle = screen.getByRole("button", { expanded: false });
    await user.click(toggle);
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Previous" })).toHaveFocus();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("uses absolute positioning by default", async () => {
    render(
      <UserSettingsClassification
        selected={ApiProfileClassification.Ai}
        onSelect={jest.fn()}
      />
    );

    const toggle = screen.getByRole("button");
    await userEvent.click(toggle);

    const optionsId = toggle.getAttribute("aria-controls");
    expect(optionsId).not.toBeNull();
    expect(
      document.getElementById(optionsId!)?.parentElement?.parentElement
    ).toHaveClass("tw-absolute");
  });

  it("opens menu and selects new classification", async () => {
    const onSelect = jest.fn();
    render(
      <UserSettingsClassification
        selected={ApiProfileClassification.Ai}
        onSelect={onSelect}
        inlineOptions
      />
    );
    const toggle = screen.getByRole("button");
    expect(toggle).toHaveTextContent(
      CLASSIFICATIONS[ApiProfileClassification.Ai].title
    );
    expect(toggle).not.toHaveAttribute("aria-controls");
    await userEvent.click(toggle);
    const optionsId = toggle.getAttribute("aria-controls");
    expect(optionsId).not.toBeNull();
    expect(document.getElementById(optionsId!)).toBeInTheDocument();
    expect(
      document.getElementById(optionsId!)?.parentElement?.parentElement
    ).toHaveClass("tw-relative");
    expect(
      document.getElementById(optionsId!)?.parentElement?.parentElement
    ).not.toHaveClass("tw-absolute");
    const option = await screen.findByRole("button", {
      name: CLASSIFICATIONS[ApiProfileClassification.Pseudonym].title,
    });
    await userEvent.click(option);
    expect(onSelect).toHaveBeenCalledWith(ApiProfileClassification.Pseudonym);
    expect(toggle).toHaveFocus();
    expect(toggle).not.toHaveAttribute("aria-controls");
  });
});
