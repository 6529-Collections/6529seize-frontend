import AgentLoginClient from "@/app/tools/agent-login/page.client";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { fireEvent, render, screen } from "@testing-library/react";

let mockLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

function submitInvalidInput(value: string) {
  // Measure writes from form use after the wallet store initializes.
  jest.mocked(Storage.prototype.setItem).mockClear();
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
}

describe("Agent login validation messages", () => {
  beforeEach(() => {
    mockLocale = "en-US";
    jest.spyOn(Storage.prototype, "getItem").mockReturnValue(null);
    jest.spyOn(Storage.prototype, "setItem").mockImplementation();
    jest.spyOn(document, "cookie", "set").mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    {
      input: "[]",
      field: "Payload",
      key: "networkBrowse.tools.loginObject",
      english: "Payload must be an object.",
    },
    {
      input: '{"account":null}',
      field: "account",
      key: "networkBrowse.tools.loginObject",
      english: "account must be an object.",
    },
    {
      input: '{"account":{},"session":[]}',
      field: "session",
      key: "networkBrowse.tools.loginObject",
      english: "session must be an object.",
    },
    {
      input: '{"account":{},"session":{"address":" "}}',
      field: "address",
      key: "networkBrowse.tools.loginString",
      english: "address must be a non-empty string.",
    },
    {
      input: '{"account":{},"session":{"address":"invalid"}}',
      field: "address",
      key: "networkBrowse.tools.loginAddress",
      english: "address must be a valid Ethereum address.",
    },
    {
      input: JSON.stringify({
        account: {},
        session: { address: "0x0000000000000000000000000000000000000000" },
      }),
      field: "accessToken",
      key: "networkBrowse.tools.loginString",
      english: "accessToken must be a non-empty string.",
    },
  ] as const)(
    "keeps the field name in $english when the language changes",
    async ({ input, field, key, english }) => {
      await loadLocaleMessages("ar");
      const { rerender } = render(<AgentLoginClient />);
      submitInvalidInput(input);
      const status = screen.getByRole("status");
      expect(status.textContent).toBe(english);

      mockLocale = "ar";
      rerender(<AgentLoginClient />);
      const translated = t("ar", key, { field });
      expect(translated).not.toBe(english);
      expect(status.textContent).toBe(translated);
      expect(screen.getByText(field, { selector: "bdi" })).toHaveAttribute(
        "dir",
        "ltr"
      );
      expect(screen.getByRole("textbox")).toHaveValue(input);
      expect(Storage.prototype.setItem).not.toHaveBeenCalled();
    }
  );

  it("uses the translated fallback for malformed JSON", async () => {
    await loadLocaleMessages("ar");
    const { rerender } = render(<AgentLoginClient />);
    submitInvalidInput("invalid-json");
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("Could not apply login.");

    mockLocale = "ar";
    rerender(<AgentLoginClient />);
    expect(status.textContent).toBe(t("ar", "networkBrowse.tools.loginFailed"));
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
  });
});
