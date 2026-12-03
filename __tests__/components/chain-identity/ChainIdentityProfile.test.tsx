import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Config } from "wagmi";
import ChainIdentityProfile from "@/components/chain-identity/ChainIdentityProfile";
import {
  ChainGatewayError,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import {
  prepareProfileReplace,
  readCurrentProfile,
} from "@/lib/chain-identity/profileSave";

// Rule version 6: an identity pays for the changes signed for it.
jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => 6,
}));
jest.mock("@/lib/chain-identity/profileSave", () => ({
  ...jest.requireActual("@/lib/chain-identity/profileSave"),
  readCurrentProfile: jest.fn(),
  prepareProfileReplace: jest.fn(),
}));

const WALLET = "0x00000000000000000000000000000000000000aa" as const;
const identity = {
  principalId: `0x${"0a".repeat(32)}`,
  profile: {
    docCid: `0x01551220${"11".repeat(32)}`,
    version: 3,
    updatedHeight: 70,
  },
} as unknown as ChainIdentity;

const renderProfile = () =>
  render(
    <ChainIdentityProfile
      wallet={WALLET}
      config={{} as Config}
      identity={identity}
      sessionKey={null}
      onChanged={jest.fn()}
    />
  );

const NOTHING_TO_SAVE = "Change a field to save your details.";

beforeEach(() => jest.clearAllMocks());

it.each([
  [
    "import_running",
    "The 6529 Network is still importing identities. You can change your details once that is done.",
  ],
  [
    "imported_doc_missing",
    "Your imported details aren't in 6529's document store yet, so they can't be changed. Try again later.",
  ],
  [
    "http_502",
    "Your saved details couldn't be read, so they can't be changed yet. Try again in a minute.",
  ],
])("says why it can't save (%s) and keeps save off", async (code, text) => {
  (readCurrentProfile as jest.Mock).mockRejectedValue(
    new ChainGatewayError(503, code, "refused")
  );
  renderProfile();
  expect(
    await screen.findByText(text, {}, { timeout: 5_000 })
  ).toBeInTheDocument();
  const save = screen.getByRole("button", { name: "Save details" });
  expect(save).toBeDisabled();
  // The disabled button names the failed read as its one reason.
  expect(save).toHaveAccessibleDescription(text);
});

it("sends only the edited field over the current document", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([
        ["bio", "gm\n"],
        ["website", "https://a.test"],
      ]),
    },
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    () => new Promise(() => undefined)
  );
  renderProfile();
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("https://a.test"));
  fireEvent.change(website, { target: { value: " https://b.test " } });
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  const fields = (prepareProfileReplace as jest.Mock).mock.calls[0][1] as Map<
    string,
    string
  >;
  expect(Object.fromEntries(fields)).toEqual({
    bio: "gm\n",
    website: "https://b.test",
  });
});

it("keeps save off until a field differs from the saved details: it would still cost a fee", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["website", "https://a.test"]]),
    },
    unreadable: false,
  });
  renderProfile();
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("https://a.test"));
  const save = screen.getByRole("button", { name: "Save details" });
  expect(save).toBeDisabled();
  // The disabled button says why, beside it and in its description.
  expect(save).toHaveAccessibleDescription(NOTHING_TO_SAVE);
  fireEvent.change(website, { target: { value: "https://b.test" } });
  expect(save).toBeEnabled();
  expect(screen.queryByText(NOTHING_TO_SAVE)).not.toBeInTheDocument();
  expect(save).not.toHaveAttribute("aria-describedby");
  // Typed back to what is saved: nothing to save again.
  fireEvent.change(website, { target: { value: "https://a.test" } });
  expect(save).toBeDisabled();
  expect(screen.getByText(NOTHING_TO_SAVE)).toBeInTheDocument();
});

it("keeps save off when only spaces around a saved value changed: it is saved trimmed", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["website", "https://a.test"]]),
    },
    unreadable: false,
  });
  renderProfile();
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("https://a.test"));
  const save = screen.getByRole("button", { name: "Save details" });
  fireEvent.change(website, { target: { value: " https://a.test  " } });
  expect(save).toBeDisabled();
  // Spaces alone in an empty field save nothing either.
  fireEvent.change(screen.getByLabelText("Banner color 1"), {
    target: { value: "   " },
  });
  expect(save).toBeDisabled();
  expect(save).toHaveAccessibleDescription(NOTHING_TO_SAVE);
  fireEvent.change(website, { target: { value: " https://b.test " } });
  expect(save).toBeEnabled();
  expect(screen.queryByText(NOTHING_TO_SAVE)).not.toBeInTheDocument();
});

it("says it is reading the current details, with a spinner, until they load", async () => {
  let resolve: (value: unknown) => void = () => undefined;
  (readCurrentProfile as jest.Mock).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  renderProfile();
  // One live region beside Save, there from the first render.
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Reading your current details.");
  expect(status.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  expect(status.parentElement).toContainElement(
    screen.getByRole("button", { name: "Save details" })
  );
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Save details" })
  ).toHaveAccessibleDescription("Reading your current details.");
  expect(screen.getByLabelText("Website")).toBeDisabled();
  // While reading, the reading status explains; the nothing-to-save hint waits.
  expect(screen.queryByText(NOTHING_TO_SAVE)).not.toBeInTheDocument();
  resolve({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["website", "https://a.test"]]),
    },
    unreadable: false,
  });
  await waitFor(() =>
    expect(screen.getByLabelText("Website")).toHaveValue("https://a.test")
  );
  expect(screen.getByRole("status")).toBe(status);
  expect(status).toBeEmptyDOMElement();
  expect(screen.getByLabelText("Website")).toBeEnabled();
});

it("names one reason at a time for a document saving replaces", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: null,
    unreadable: true,
  });
  renderProfile();
  const unreadable =
    "Your saved details couldn't be read. Saving replaces them with these fields.";
  expect(await screen.findByText(unreadable)).toBeInTheDocument();
  const save = screen.getByRole("button", { name: "Save details" });
  // Nothing typed yet: Save is off for that reason alone.
  expect(save).toHaveAccessibleDescription(NOTHING_TO_SAVE);
  fireEvent.change(screen.getByLabelText("Website"), {
    target: { value: "https://b.test" },
  });
  // Typed: Save is on, and says what saving does.
  expect(save).toBeEnabled();
  expect(save).toHaveAccessibleDescription(unreadable);
});

it("turns save on when a saved field is cleared", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["website", "https://a.test"]]),
    },
    unreadable: false,
  });
  renderProfile();
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("https://a.test"));
  fireEvent.change(website, { target: { value: "" } });
  expect(screen.getByRole("button", { name: "Save details" })).toBeEnabled();
});

it("says the wallet signs when the fee is above what this browser's key signs on its own", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["website", "https://a.test"]]),
    },
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    async (
      _identity: unknown,
      _fields: unknown,
      signing: { readonly onWalletFallback?: () => void }
    ) => {
      signing.onWalletFallback?.();
      return {
        draft: { fee: { maxFee: "412500000000000000" } },
        signer: { keyType: 1, sign: jest.fn() },
      };
    }
  );
  renderProfile();
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("https://a.test"));
  fireEvent.change(website, { target: { value: "https://b.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  expect(
    await screen.findByText(
      "The fee is more than this browser's key signs on its own, so your wallet signs this change."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Fee: at most 0.4125 $fake6529, from your identity's balance."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Sign with wallet" })
  ).toBeInTheDocument();
});
