import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateDropReplying from "@/components/waves/CreateDropReplying";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ActiveDropAction } from "@/types/dropInteractionTypes";

describe("CreateDropReplying", () => {
  const drop = { author: { handle: "bob" } } as unknown as ApiDrop;

  it("shows label according to action", () => {
    render(
      <CreateDropReplying
        drop={drop}
        action={ActiveDropAction.REPLY}
        onCancel={jest.fn()}
        disabled={false}
      />
    );
    expect(screen.getByText("Replying to")).toHaveTextContent(
      "Replying to bob"
    );
    expect(screen.getByRole("button", { name: "Cancel reply" })).toBeEnabled();
    render(
      <CreateDropReplying
        drop={drop}
        action={ActiveDropAction.QUOTE}
        onCancel={jest.fn()}
        disabled={false}
      />
    );
    expect(screen.getByText("Quoting")).toHaveTextContent("Quoting bob");
    expect(screen.getByRole("button", { name: "Cancel quote" })).toBeEnabled();
  });

  it("keeps the author handle intact when the language changes", () => {
    const view = render(
      <CreateDropReplying
        drop={drop}
        action={ActiveDropAction.QUOTE}
        onCancel={jest.fn()}
        disabled={false}
      />
    );
    try {
      act(() => saveLanguagePreference("fr-FR"));
      expect(view.container).toHaveTextContent(
        t("fr-FR", "waves.composition.dropComposer.quoting", { handle: "bob" })
      );
      expect(
        screen.getByRole("button", {
          name: t("fr-FR", "waves.composition.dropComposer.cancelQuote"),
        })
      ).toBeEnabled();
      expect(screen.getByText("bob")).toHaveAttribute(
        "data-wave-typography",
        "preserve"
      );
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });

  it("calls onCancel when button clicked", async () => {
    const onCancel = jest.fn();
    render(
      <CreateDropReplying
        drop={drop}
        action={ActiveDropAction.REPLY}
        onCancel={onCancel}
        disabled={false}
      />
    );
    await userEvent.click(screen.getByRole("button"));
    expect(onCancel).toHaveBeenCalled();
  });

  it("disables button when disabled prop true", () => {
    render(
      <CreateDropReplying
        drop={drop}
        action={ActiveDropAction.REPLY}
        onCancel={jest.fn()}
        disabled
      />
    );
    expect(screen.getByRole("button")).toBeDisabled();
  });
});
