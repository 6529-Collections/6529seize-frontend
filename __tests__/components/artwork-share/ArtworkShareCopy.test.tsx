import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ArtworkShareCopy from "@/components/artwork-share/ArtworkShareCopy";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { t } from "@/i18n/messages";

const url = "https://6529.io/the-memes/7";
const caption = `Meme #7\nby Artist · The Memes\n${url}`;
const writeText = jest.fn<Promise<void>, [string]>();
const originalClipboard = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard"
);

function renderCopy(isCaption = false) {
  return render(
    <ArtworkShareCopy
      value={isCaption ? caption : url}
      locale="en-US"
      caption={isCaption}
    />
  );
}

function expectSelectedField(isCaption: boolean) {
  const field = screen.getByRole("textbox", {
    name: t(
      "en-US",
      isCaption ? "artworkShare.captionLabel" : "artworkShare.artworkLink"
    ),
  });
  if (
    !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
  ) {
    throw new TypeError("Expected a selectable text field");
  }
  expect(field).toBeVisible();
  expect(field).toHaveFocus();
  expect(field).toHaveValue(isCaption ? caption : url);
  expect(field).toHaveAttribute("readonly");
  expect(field.selectionStart).toBe(0);
  expect(field.selectionEnd).toBe(field.value.length);
}

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});

afterAll(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

it("keeps the URL visible and selects its complete value on focus", () => {
  renderCopy();
  screen.getByRole("textbox").focus();
  expectSelectedField(false);
});

it("opens and closes the caption with the keyboard", async () => {
  renderCopy(true);
  const disclosure = screen.getByRole("button", {
    name: t("en-US", "artworkShare.captionLabel"),
  });
  expect(disclosure).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

  disclosure.focus();
  await userEvent.keyboard("{Enter}");
  expect(disclosure).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("textbox")).toHaveValue(caption);
  expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
  await userEvent.keyboard("{Enter}");
  expect(disclosure).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

it("copies the caption without requiring its disclosure to open", async () => {
  renderCopy(true);
  await userEvent.click(screen.getByRole("button", { name: "Copy caption" }));

  expect(writeText).toHaveBeenCalledWith(caption);
  expect(screen.getByRole("status")).toHaveTextContent("Copied");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

it("does not announce success before the clipboard operation completes", async () => {
  let finishCopy!: () => void;
  writeText.mockReturnValue(
    new Promise<void>((resolve) => {
      finishCopy = resolve;
    })
  );
  renderCopy();

  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  expect(writeText).toHaveBeenCalledWith(url);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  await act(async () => finishCopy());
  expect(screen.getByRole("status")).toHaveTextContent("Copied");
});

it.each([false, true])(
  "exposes and selects the exact text after clipboard denial (caption: %s)",
  async (isCaption) => {
    writeText.mockRejectedValue(
      new DOMException("Permission denied", "NotAllowedError")
    );
    renderCopy(isCaption);

    await userEvent.click(
      screen.getByRole("button", {
        name: isCaption ? "Copy caption" : "Copy link",
      })
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      t("en-US", "artworkShare.copyError")
    );
    expectSelectedField(isCaption);
  }
);

it.each([false, true])(
  "offers manual copying when the clipboard API is missing (caption: %s)",
  async (isCaption) => {
    Reflect.deleteProperty(navigator, "clipboard");
    renderCopy(isCaption);

    await userEvent.click(
      screen.getByRole("button", {
        name: isCaption ? "Copy caption" : "Copy link",
      })
    );

    expect(writeText).not.toHaveBeenCalled();
    expectSelectedField(isCaption);
  }
);

it.each([false, true])(
  "selects the fallback again after a second denied copy (caption: %s)",
  async (isCaption) => {
    writeText.mockRejectedValue(new Error("Clipboard blocked"));
    renderCopy(isCaption);
    const copy = screen.getByRole("button", {
      name: isCaption ? "Copy caption" : "Copy link",
    });
    await userEvent.click(copy);
    expectSelectedField(isCaption);
    if (isCaption) {
      await userEvent.click(
        screen.getByRole("button", {
          name: t("en-US", "artworkShare.captionLabel"),
        })
      );
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    }

    await userEvent.click(copy);

    expect(writeText).toHaveBeenCalledTimes(2);
    await waitFor(() => expectSelectedField(isCaption));
  }
);

it("clears denial feedback after a successful retry", async () => {
  writeText.mockRejectedValueOnce(new Error("Clipboard blocked"));
  renderCopy(true);
  const copy = screen.getByRole("button", { name: "Copy caption" });
  await userEvent.click(copy);
  expect(screen.getByRole("status")).toHaveTextContent(
    t("en-US", "artworkShare.copyError")
  );

  await userEvent.click(copy);

  expect(screen.getByRole("status")).toHaveTextContent("Copied");
  expect(screen.getByRole("status")).not.toHaveTextContent(
    t("en-US", "artworkShare.copyError")
  );
});

it.each([false, true])(
  "clears old feedback and blocks duplicate writes on repeat copy (caption: %s)",
  async (isCaption) => {
    let resolveWrite!: () => void;
    renderCopy(isCaption);
    const copy = screen.getByRole("button", {
      name: isCaption ? "Copy caption" : "Copy link",
    });
    const status = screen.getByRole("status");
    await userEvent.click(copy);
    expect(status).toHaveTextContent("Copied");
    if (isCaption) expect(copy).toHaveTextContent("Copy caption");

    writeText.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      })
    );
    await userEvent.keyboard("{Enter}");
    expect(status).toBeEmptyDOMElement();
    expect(copy).toHaveFocus();
    expect(copy).toHaveAttribute("aria-disabled", "true");
    expect(copy).toHaveAttribute("aria-busy", "true");
    await userEvent.keyboard("{Enter}");
    expect(writeText).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveWrite();
    });

    expect(status).toHaveTextContent("Copied");
    expect(copy).not.toHaveAttribute("aria-disabled");
    expect(copy).not.toHaveAttribute("aria-busy");
    expect(copy).toHaveFocus();
    if (isCaption) {
      expect(copy).toHaveTextContent("Copy caption");
    }
  }
);

it("preserves focus if the user moves away before clipboard denial", async () => {
  let rejectWrite!: (error: Error) => void;
  writeText.mockReturnValueOnce(
    new Promise<void>((_resolve, reject) => {
      rejectWrite = reject;
    })
  );
  renderCopy(true);
  const copy = screen.getByRole("button", { name: "Copy caption" });
  const disclosure = screen.getByRole("button", { name: "Caption and link" });
  await userEvent.click(copy);
  disclosure.focus();

  await act(async () => {
    rejectWrite(new Error("denied"));
  });

  expect(disclosure).toHaveFocus();
  expect(disclosure).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
    t("en-US", "artworkShare.copyError")
  );
});

it.each(MESSAGE_LOCALES)(
  "keeps the visible and accessible caption action identical for %s",
  async (locale) => {
    render(<ArtworkShareCopy locale={locale} value={caption} caption />);
    const label = t(locale, "artworkShare.copyCaption");
    const copy = screen.getByRole("button", { name: label });
    expect(copy).toHaveTextContent(label);
    await userEvent.click(copy);
    expect(copy).toHaveAccessibleName(label);
    expect(copy).toHaveTextContent(label);
    expect(screen.getByRole("status")).toHaveTextContent(
      t(locale, "artworkShare.copied")
    );
    expect(writeText).toHaveBeenCalledWith(caption);
  }
);

it.each([false, true])(
  "ignores a second synchronous copy activation while the first is pending (caption: %s)",
  async (isCaption) => {
    let resolveWrite!: () => void;
    writeText.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      })
    );
    renderCopy(isCaption);
    const button = screen.getByRole("button", {
      name: isCaption ? "Copy caption" : "Copy link",
    });
    act(() => {
      button.click();
      button.click();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveWrite();
    });
  }
);
