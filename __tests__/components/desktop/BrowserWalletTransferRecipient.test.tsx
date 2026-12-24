import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BrowserWalletTransferRecipient from "@/components/desktop/BrowserWalletTransferRecipient";

const mockFetchIdentity = jest.fn();
const mockGetCode = jest.fn();
const onConfirmedChange = jest.fn();
let mockClientUid: string | null;

jest.mock("wagmi", () => ({
  usePublicClient: () =>
    mockClientUid === null
      ? undefined
      : { uid: mockClientUid, getCode: mockGetCode },
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: (...args: unknown[]) => mockFetchIdentity(...args),
  getStructuredApiErrorStatus: jest.fn(),
}));

const view = () => (
  <BrowserWalletTransferRecipient
    locale="en-US"
    chainId={1}
    recipient="0x1111111111111111111111111111111111111111"
    confirmed={false}
    onConfirmedChange={onConfirmedChange}
    checkboxId="confirm-recipient"
  />
);

const unavailable =
  "We couldn’t check whether this address is a contract. You could lose your NFTs. Send only if you know this address can receive them.";

describe("BrowserWalletTransferRecipient contract check", () => {
  beforeEach(() => {
    mockClientUid = "public";
    mockFetchIdentity
      .mockReset()
      .mockResolvedValue({ handle: "recipient6529" });
    mockGetCode.mockReset();
    onConfirmedChange.mockClear();
  });

  it("preserves the address order and isolates the profile name in a right-to-left page", async () => {
    mockGetCode.mockResolvedValue(undefined);
    mockFetchIdentity.mockResolvedValue({ handle: "آزمایش6529" });
    render(<div dir="rtl">{view()}</div>);
    expect(
      screen.getByLabelText("0x1111111111111111111111111111111111111111")
    ).toHaveAttribute("dir", "ltr");
    expect(await screen.findByText("آزمایش6529")).toHaveAttribute(
      "dir",
      "auto"
    );
  });

  it("keeps confirmation explicit without a read client", async () => {
    mockClientUid = null;
    render(view());
    await screen.findByText(/recipient6529/);
    expect(mockGetCode).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(unavailable);
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toHaveAccessibleDescription(unavailable);
    expect(checkbox).not.toBeChecked();
    expect(onConfirmedChange).not.toHaveBeenCalled();
    await userEvent.click(checkbox);
    expect(onConfirmedChange).toHaveBeenCalledWith(true);
  });

  it("announces a failed check even when a profile is available", async () => {
    mockGetCode.mockRejectedValue(new Error("Read unavailable"));
    render(view());
    expect(await screen.findByRole("alert")).toHaveTextContent(unavailable);
    expect(await screen.findByText(/recipient6529/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription(
      unavailable
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onConfirmedChange).not.toHaveBeenCalled();
  });

  it("replaces an earlier result while checking a new client", async () => {
    mockGetCode
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce("0x6080");
    const { rerender } = render(view());
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("checkbox")).not.toHaveAttribute(
      "aria-describedby"
    );
    rerender(view());
    expect(mockGetCode).toHaveBeenCalledTimes(1);

    mockClientUid = "adapter";
    rerender(view());
    expect(screen.getByRole("status")).toHaveTextContent(
      /Checking whether this address is a contract/
    );
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription(
      /Send only if you know this address can receive these NFTs/
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /This address is a contract/
    );
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription(
      /This address is a contract/
    );
    expect(mockGetCode).toHaveBeenCalledTimes(2);
    expect(onConfirmedChange).not.toHaveBeenCalled();
  });
});

describe("BrowserWalletTransferRecipient", () => {
  it.each(["recipient6529", "نور"])(
    "isolates the profile name %s from its translated label",
    async (name) => {
      mockClientUid = null;
      mockFetchIdentity.mockReset().mockResolvedValue({ handle: name });
      const recipient = "0x1111111111111111111111111111111111111111";

      render(
        <BrowserWalletTransferRecipient
          locale="en-US"
          chainId={1}
          recipient={recipient}
          confirmed={false}
          onConfirmedChange={jest.fn()}
          checkboxId="recipient-confirmation"
        />
      );

      const profile = await screen.findByText("6529 profile:");
      expect(profile.textContent).toBe(`6529 profile: ${name}`);
      const handle = within(profile).getByText(name, { selector: "bdi" });
      expect(handle).toHaveAttribute("dir", "auto");
      expect(screen.getByLabelText(recipient)).toHaveTextContent(recipient);
      expect(screen.getByRole("checkbox")).not.toBeChecked();
    }
  );
});
