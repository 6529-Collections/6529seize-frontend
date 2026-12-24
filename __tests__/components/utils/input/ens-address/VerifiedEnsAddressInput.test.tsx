import { fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { DropForgePayArtistSection } from "@/components/drop-forge/launch/view/pay-artist-section";
import VerifiedEnsAddressInput from "@/components/utils/input/ens-address/VerifiedEnsAddressInput";
import AirdropConfig from "@/components/waves/memes/submission/components/AirdropConfig";
import PaymentConfig from "@/components/waves/memes/submission/components/PaymentConfig";
import type {
  AirdropEntry,
  PaymentInfo,
} from "@/components/waves/memes/submission/types/OperationalData";

const artist = "0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed";
const artistChecksummed = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const pasted = "0xfb6916095ca1df60bb79ce92ce3ea74c37c5d359";

const mockEnsAddress = jest.fn();

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));

jest.mock("wagmi", () => ({
  useEnsName: () => ({ data: null, isLoading: false }),
  useEnsAddress: (parameters: { name?: string; chainId: number }) =>
    mockEnsAddress(parameters),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  mockEnsAddress.mockImplementation(({ name }: { name?: string }) =>
    name === "artist.eth"
      ? { data: artist, isLoading: false, isError: false }
      : { data: null, isLoading: false, isError: false }
  );
});

function Field({ onAddress }: { readonly onAddress: jest.Mock }) {
  return (
    <VerifiedEnsAddressInput ariaLabel="Payout" onAddressChange={onAddress} />
  );
}

function type(value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Payout" }), {
    target: { value },
  });
}

describe("VerifiedEnsAddressInput", () => {
  it("does not use the address embedded after a non-ENS label", () => {
    const onAddress = jest.fn();
    render(<Field onAddress={onAddress} />);

    type(`Artist Wallet - ${pasted}`);

    expect(onAddress).toHaveBeenLastCalledWith("");
    expect(screen.queryByText(new RegExp(pasted, "i"))).toBeNull();
    expect(screen.getByText(/No address is used yet/)).toBeInTheDocument();
  });

  it("resolves the ENS part forward and ignores a pasted address suffix", () => {
    const onAddress = jest.fn();
    render(<Field onAddress={onAddress} />);

    type(`artist.eth - ${pasted}`);

    expect(mockEnsAddress).toHaveBeenCalledWith({
      name: "artist.eth",
      chainId: 1,
    });
    expect(onAddress).toHaveBeenLastCalledWith(artist);
    expect(onAddress).not.toHaveBeenCalledWith(pasted);
    expect(screen.getByText(artistChecksummed)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("Address used:")).toHaveTextContent(
      `Address used: ${artistChecksummed}`
    );
  });

  it("does not use any address when the name does not resolve", () => {
    const onAddress = jest.fn();
    render(<Field onAddress={onAddress} />);

    type(`unknown.eth - ${pasted}`);

    expect(onAddress).toHaveBeenLastCalledWith("");
    expect(screen.queryByText(/Address used/)).toBeNull();
  });

  it("still accepts a plain wallet address and shows it checksummed", () => {
    const onAddress = jest.fn();
    render(<Field onAddress={onAddress} />);

    type(artist);

    expect(onAddress).toHaveBeenLastCalledWith(artist);
    expect(screen.getByText(artistChecksummed)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("Address used:")).toHaveTextContent(
      `Address used: ${artistChecksummed}`
    );
    expect(
      screen.getByRole("textbox", { name: "Payout" })
    ).toHaveAccessibleDescription(`Address used: ${artistChecksummed}`);
  });

  it("shows a plain recipient once and describes the resolved address for an ENS name", () => {
    const onAddress = jest.fn();
    render(
      <>
        <VerifiedEnsAddressInput
          ariaLabel="Payout"
          ariaDescribedBy="payout-description"
          value={artist}
          recipientOnly
          renderField={(input) => (
            <div data-testid="recipient-field">{input}</div>
          )}
          onAddressChange={onAddress}
        />
        <p id="payout-description">Artist wallet</p>
      </>
    );
    const input = screen.getByRole("textbox", { name: "Payout" });
    const note = screen.getByRole("status");
    expect(input).toHaveValue(artistChecksummed);
    expect(note).toBeEmptyDOMElement();
    expect(input).toHaveAccessibleDescription("Artist wallet");
    expect(screen.queryByText(/Address used|Resolves to/)).toBeNull();

    type(`artist.eth - ${pasted}`);

    expect(input).toHaveValue("artist.eth");
    expect(onAddress).toHaveBeenLastCalledWith(artist);
    expect(onAddress).not.toHaveBeenCalledWith(pasted);
    expect(input).toHaveAccessibleDescription(
      `Artist wallet Resolves to ${artistChecksummed}`
    );
    expect(note).toHaveTextContent(`Resolves to ${artistChecksummed}`);
    expect(screen.getByTestId("recipient-field")).not.toContainElement(
      screen.getByText(artistChecksummed)
    );

    type(pasted);
    expect(onAddress).toHaveBeenLastCalledWith(pasted);
    expect(note).toBeEmptyDOMElement();
    expect(screen.queryByText(/Address used|Resolves to/)).toBeNull();
  });
});

it("describes the Pay Artist recipient while resolving and when the lookup fails", () => {
  mockEnsAddress.mockReturnValue({
    data: null,
    isLoading: true,
    isError: false,
  });
  const props: ComponentProps<typeof DropForgePayArtistSection> = {
    mintStat: {
      id: 1,
      mint_date: null,
      total_count: 104,
      mint_count: 26,
      subscriptions_count: 78,
      proceeds_eth: 6.79016,
      proceeds_usd: 0,
      artist_split_eth: 3.39508,
      artist_split_usd: 0,
      payment_details: null,
    },
    mintStatLoading: false,
    mintStatError: null,
    payArtistAmountEth: "3.39508",
    payArtistAddressInput: "unknown.eth",
    payArtistAddressLoading: true,
    payArtistAddressError: null,
    payArtistAddressMissing: false,
    payArtistActionDisabled: true,
    payArtistWritePending: false,
    onPayArtistAmountChange: jest.fn(),
    onPayArtistResolvedAddressChange: jest.fn(),
    onPayArtistAddressLoadingChange: jest.fn(),
    onPayArtistAddressEnsErrorChange: jest.fn(),
    runPayArtistWrite: jest.fn(),
    mintingClaimActionPending: null,
    onMintingClaimActionToggle: jest.fn(),
  };
  const view = render(<DropForgePayArtistSection {...props} />);
  const input = screen.getByRole("textbox", { name: "Payment Address" });
  const feedback = screen.getByText("Resolving ENS…", { selector: "output" });
  expect(input).toHaveAccessibleDescription("Resolving ENS…");
  expect(
    screen.getByRole("spinbutton", { name: "Pay Artist (ETH)" })
  ).toHaveValue(3.39508);

  mockEnsAddress.mockReturnValue({
    data: null,
    isLoading: false,
    isError: true,
  });
  view.rerender(
    <DropForgePayArtistSection
      {...props}
      payArtistAddressLoading={false}
      payArtistAddressError="Could not resolve ENS name"
    />
  );
  expect(feedback).toHaveTextContent("Could not resolve ENS name");
  expect(input).toHaveAccessibleDescription("Could not resolve ENS name");
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("button", { name: "Pay Artist" })).toBeDisabled();
});

describe("submission payout inputs", () => {
  function PaymentHarness() {
    const [info, setInfo] = useState<PaymentInfo>({
      payment_address: "",
      has_designated_payee: false,
      designated_payee_name: "",
    });
    return (
      <>
        <PaymentConfig paymentInfo={info} onPaymentInfoChange={setInfo} />
        <output aria-label="Saved payment address">
          {info.payment_address}
        </output>
      </>
    );
  }

  it("links the payment field to the error and then to the address in use", () => {
    render(<PaymentHarness />);
    const input = screen.getByRole("textbox", { name: "Payment Address" });
    expect(input).toBeRequired();
    mockEnsAddress.mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
    });
    fireEvent.change(input, { target: { value: "unknown.eth" } });
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Could not resolve ENS name/);

    mockEnsAddress.mockReturnValue({
      data: artist,
      isLoading: false,
      isError: false,
    });
    fireEvent.change(input, { target: { value: "artist.eth" } });
    expect(input).toBeValid();
    expect(input).toHaveAccessibleDescription(
      `Address used: ${artistChecksummed}`
    );
  });

  it("PaymentConfig saves only a verified address", () => {
    render(<PaymentHarness />);
    const input = screen.getByPlaceholderText("0x... or ENS");

    fireEvent.change(input, { target: { value: `Artist - ${pasted}` } });
    expect(screen.getByLabelText("Saved payment address")).toHaveTextContent(
      /^$/
    );

    fireEvent.change(input, { target: { value: "artist.eth" } });
    expect(screen.getByLabelText("Saved payment address")).toHaveTextContent(
      artist
    );
  });

  function AirdropHarness() {
    const [entries, setEntries] = useState<AirdropEntry[]>([
      { id: "a", address: "", count: 20 },
    ]);
    return (
      <>
        <AirdropConfig entries={entries} onEntriesChange={setEntries} />
        <output aria-label="Saved airdrop address">
          {entries[0]?.address}
        </output>
      </>
    );
  }

  it("focuses the new airdrop address and the adjacent address after removal", () => {
    render(<AirdropHarness />);
    const first = screen.getByRole("textbox", { name: "Wallet Address" });
    fireEvent.click(screen.getByRole("button", { name: "Add Address" }));
    const fields = screen.getAllByRole("textbox", { name: "Wallet Address" });
    expect(fields[1]).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Remove address 2" }));
    expect(first).toHaveFocus();
  });

  it("mirrors the Persian count while keeping the address and its checkmark together", async () => {
    const locale = "fa-IR";
    await loadLocaleMessages(locale);
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    render(
      <div lang={locale} dir="rtl">
        <AirdropHarness />
      </div>
    );

    const address = screen.getByRole("textbox", {
      name: t(locale, "waveArtSubmission.labelWalletAddress"),
    });
    const count = screen.getByRole("spinbutton", {
      name: t(locale, "waves.artSubmission.airdrop.countLabel"),
    });
    fireEvent.change(address, { target: { value: "artist.eth" } });
    expect(address).toHaveAccessibleDescription(
      t(locale, "ensAddressInput.addressUsed", { address: artistChecksummed })
    );
    expect(screen.getByText(artistChecksummed)).toHaveAttribute("dir", "ltr");
    expect(address.parentElement).not.toContainElement(
      screen.getByText(artistChecksummed)
    );
    expect(address.parentElement).toHaveAttribute("dir", "ltr");
    expect(count.parentElement).toHaveAttribute("dir", "rtl");
    for (const field of [address, count]) {
      expect(field).toHaveClass("tw-pe-11", "tw-ps-4");
      expect(field.nextElementSibling).toHaveClass("tw-end-3");
    }
    const add = screen.getByRole("button", {
      name: t(locale, "waveArtSubmission.actionAddAddress"),
    });
    expect(add).toHaveClass("-tw-ms-2");
    fireEvent.click(add);
    expect(
      screen.getAllByRole("button").filter((button) => button !== add)
    ).toHaveLength(2);
    for (const button of screen.getAllByRole("button"))
      expect(button).toHaveClass("-tw-ms-2");
  });

  it("AirdropConfig saves only a verified address", () => {
    render(<AirdropHarness />);
    const input = screen.getByPlaceholderText("0x... or ENS");

    fireEvent.change(input, { target: { value: `Collector - ${pasted}` } });
    expect(screen.getByLabelText("Saved airdrop address")).toHaveTextContent(
      /^$/
    );

    fireEvent.change(input, { target: { value: pasted } });
    expect(screen.getByLabelText("Saved airdrop address")).toHaveTextContent(
      pasted
    );
  });
});
