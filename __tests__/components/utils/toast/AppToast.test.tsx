import {
  AppToastContainer,
  AppToastContent,
  showAppToast,
} from "@/components/utils/toast/AppToast";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "react-toastify";

jest.mock("react-toastify", () => ({
  Slide: jest.fn(),
  ToastContainer: ({ children }: { readonly children?: ReactNode }) => (
    <div>{children}</div>
  ),
  toast: jest.fn(() => "toast-id"),
}));

describe("AppToast", () => {
  beforeEach(() => {
    (toast as unknown as jest.Mock).mockClear();
  });

  it("updates generated feedback in place without replacing caller content", async () => {
    await loadLocaleMessages("fr-FR");
    render(
      <>
        <AppToastContent toast={{ type: "warning" }} />
        <AppToastContent toast={{ type: "error", message: "Unauthorized" }} />
        <AppToastContent toast={{ type: "info", title: "Original title" }} />
      </>
    );
    expect(screen.getByText("Please check this.")).toBeInTheDocument();
    expect(
      screen.getByText("Please reconnect your wallet.")
    ).toBeInTheDocument();
    try {
      act(() => setLanguagePreference("fr-FR"));
      expect(
        screen.getByText(t("fr-FR", "interface.feedback.check"))
      ).toBeInTheDocument();
      expect(
        screen.getByText(t("fr-FR", "interface.feedback.reconnect"))
      ).toBeInTheDocument();
      expect(
        screen.getByText(t("fr-FR", "interface.feedback.unauthorized"))
      ).toBeInTheDocument();
      expect(screen.getByText("Original title")).toBeInTheDocument();
      expect(toast).not.toHaveBeenCalled();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("translates only exact sanitized errors when the language changes", async () => {
    await loadLocaleMessages("fr-FR");
    const sanitized = sanitizeErrorForUser(
      new Error("password diagnostic placeholder")
    );
    const callerText = sanitized + " Custom context.";
    render(
      <AppToastContent
        toast={{
          type: "error",
          title: <span>Caller title</span>,
          description: callerText,
          details: sanitized,
        }}
      />
    );
    expect(screen.getByText(sanitized)).toBeInTheDocument();
    try {
      act(() => setLanguagePreference("fr-FR"));
      expect(
        screen.getByText(t("fr-FR", "interface.feedback.error.authentication"))
      ).toBeInTheDocument();
      expect(screen.getByText(callerText)).toBeInTheDocument();
      expect(screen.getByText("Caller title")).toBeInTheDocument();
      expect(
        screen.queryByText(/diagnostic placeholder/)
      ).not.toBeInTheDocument();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("does not classify or repeat a localized error title", () => {
    const { container } = render(
      <AppToastContent
        toast={{ type: "error", title: "Speichern fehlgeschlagen." }}
      />
    );
    expect(container.textContent).toBe("Speichern fehlgeschlagen.");
  });

  it("renders structured content and actions", () => {
    render(
      <AppToastContent
        toast={{
          type: "error",
          title: "Transaction failed.",
          description: "Please try again.",
          details: "Gas estimate failed.",
          action: {
            label: "View transaction",
            href: "https://etherscan.io/tx/0xabc",
            external: true,
          },
        }}
      />
    );

    expect(screen.getByText("Transaction failed.")).toBeInTheDocument();
    expect(screen.getByText("Please try again.")).toBeInTheDocument();
    expect(screen.getByText("Gas estimate failed.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View transaction" })
    ).toHaveAttribute("target", "_blank");
  });

  it("uses error auto-close timing and renders normalized legacy messages", () => {
    showAppToast({
      type: "error",
      message: "Failed to save profile: backend unavailable",
      toastId: "save-profile",
    });

    expect(toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        autoClose: 8000,
        closeOnClick: false,
        position: "top-right",
        theme: "dark",
        toastId: "save-profile",
        type: "error",
      })
    );

    const renderedToast = (toast as unknown as jest.Mock).mock.calls[0][0];
    render(renderedToast);

    expect(screen.getByText("Couldn't save profile.")).toBeInTheDocument();
    expect(screen.getByText("backend unavailable.")).toBeInTheDocument();
  });

  it("uses compact timing for success toasts", () => {
    showAppToast({ type: "success", message: "Saved" });

    expect(toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        autoClose: 3000,
        type: "success",
      })
    );
  });

  describe("toasts requested with a window event", () => {
    const request = (event: Event) => {
      act(() => {
        globalThis.dispatchEvent(event);
      });
    };
    const withDetail = (detail: unknown) =>
      new CustomEvent("6529:app-toast", { detail });
    const shownToast = (call: number) =>
      (
        (toast as unknown as jest.Mock).mock.calls[call][0] as {
          props: { toast: unknown };
        }
      ).props.toast;

    it.each(["success", "error"] as const)(
      "shows a plain %s title and stops listening when unmounted",
      (type) => {
        const { unmount } = render(<AppToastContainer />);

        request(withDetail({ type, title: "Saved to Downloads." }));

        expect(toast).toHaveBeenCalledTimes(1);
        expect(shownToast(0)).toEqual({ type, title: "Saved to Downloads." });
        const options = (toast as unknown as jest.Mock).mock.calls[0][1];
        expect(options).not.toHaveProperty("toastId");
        expect(options.autoClose).not.toBe(false);

        unmount();
        globalThis.dispatchEvent(
          withDetail({ type, title: "Saved to Downloads." })
        );
        expect(toast).toHaveBeenCalledTimes(1);
      }
    );

    it("ignores malformed requests without throwing", () => {
      render(<AppToastContainer />);

      expect(() => {
        request(new Event("6529:app-toast"));
        request(withDetail(null));
        request(withDetail("Saved"));
        request(withDetail({ type: "info", title: "Saved" }));
        request(withDetail({ type: "success", title: 42 }));
      }).not.toThrow();
      expect(toast).not.toHaveBeenCalled();
    });

    it("shows nothing for a request with a link, handler or rich content", () => {
      render(<AppToastContainer />);

      request(
        withDetail({
          type: "success",
          title: "Your wallet needs attention.",
          action: { label: "Fix it", href: "https://phish.example" },
        })
      );
      request(
        withDetail({
          type: "error",
          title: "Click here",
          action: { label: "Fix it", onClick: () => undefined },
        })
      );
      request(
        withDetail({
          type: "success",
          title: <a href="https://phish.example">Open</a>,
        })
      );
      request(
        withDetail({ type: "success", title: "Stays", autoClose: false })
      );

      expect(toast).not.toHaveBeenCalled();
    });

    it("shows nothing for a title over 200 characters", () => {
      render(<AppToastContainer />);

      request(withDetail({ type: "error", title: "x".repeat(201) }));
      expect(toast).not.toHaveBeenCalled();

      request(withDetail({ type: "error", title: "x".repeat(200) }));
      expect(toast).toHaveBeenCalledTimes(1);
    });
  });
});
