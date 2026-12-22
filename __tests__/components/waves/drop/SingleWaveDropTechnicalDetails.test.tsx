import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SingleWaveDropTechnicalDetails } from "@/components/waves/drop/SingleWaveDropTechnicalDetails";
import { MemesSubmissionAdditionalInfoKey as Key } from "@/components/waves/memes/submission/types/OperationalData";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { loadLocaleMessages } from "@/i18n/messages";

const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));
jest.mock("@/components/utils/input/ens-address/EnsAddressDisplay", () => ({
  __esModule: true,
  default: ({ address }: { readonly address: string }) => (
    <span>{address}</span>
  ),
}));
jest.mock("react-tooltip", () => ({ Tooltip: () => null }));

const drop = {
  id: "technical",
  metadata: [
    {
      data_key: Key.PAYMENT_INFO,
      data_value: JSON.stringify({
        payment_address: "0xAa12",
        has_designated_payee: true,
        designated_payee_name: "Test 12,345",
      }),
    },
    {
      data_key: Key.AIRDROP_CONFIG,
      data_value: JSON.stringify([{ address: "0xbB34", count: 12345 }]),
    },
    {
      data_key: Key.ALLOWLIST_BATCHES,
      data_value: JSON.stringify([
        { contract: "0xCc56", token_ids: "0007, 0012, 12345" },
      ]),
    },
  ],
} as ExtendedDrop;

const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const writeText = jest.fn();

beforeAll(async () => {
  await loadLocaleMessages("de-DE");
});
beforeEach(() => {
  mockSetToast.mockClear();
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
});
afterEach(() => {
  if (clipboard) {
    Object.defineProperty(navigator, "clipboard", clipboard);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

it("updates copy feedback and counts on language changes without translating user data", async () => {
  const view = render(<SingleWaveDropTechnicalDetails drop={drop} />);
  fireEvent.click(screen.getByRole("button", { name: "Technical details" }));
  expect(screen.getByText("×12,345")).toBeInTheDocument();
  jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
  view.rerender(<SingleWaveDropTechnicalDetails drop={drop} />);
  expect(
    screen.getByRole("button", { name: "Technische Details" })
  ).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("×12.345")).toBeInTheDocument();
  expect(screen.getByText("0007, 0012, 12345")).toBeInTheDocument();
  expect(screen.getByText("Test 12,345")).toBeInTheDocument();
  for (const button of screen.getAllByTitle("Adresse kopieren")) {
    fireEvent.click(button);
  }
  expect(writeText.mock.calls).toEqual([["0xAa12"], ["0xbB34"], ["0xCc56"]]);
  await waitFor(() => expect(mockSetToast).toHaveBeenCalledTimes(3));
  expect(mockSetToast).toHaveBeenCalledWith({
    message: "In die Zwischenablage kopiert.",
    type: "success",
  });
});

it.each(["unavailable", "denied"])(
  "translates clipboard errors when access is %s",
  async (reason) => {
    if (reason === "denied") {
      writeText.mockRejectedValueOnce(new Error("blocked"));
    } else {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: undefined,
      });
    }
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    render(<SingleWaveDropTechnicalDetails drop={drop} />);
    fireEvent.click(screen.getByRole("button", { name: "Technische Details" }));
    fireEvent.click(screen.getAllByTitle("Adresse kopieren")[0]!);
    await waitFor(() =>
      expect(mockSetToast).toHaveBeenCalledWith({
        message: "Kopieren in die Zwischenablage nicht möglich.",
        type: "error",
      })
    );
  }
);
