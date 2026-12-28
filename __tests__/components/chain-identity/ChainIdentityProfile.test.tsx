import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { requestDrip } from "@/lib/chain-identity/drip";
import { submitAndAwait } from "@/lib/chain-identity/operation";
import { profileWalletShort } from "@/components/chain-identity/ProfileFeeRequest";
import { contentCidOf } from "@/lib/identity-content/contentCid";
import {
  pinImage,
  profileCapabilities,
} from "@/lib/identity-content/publication";
import type { Config } from "wagmi";
import ChainIdentityProfile from "@/components/chain-identity/ChainIdentityProfile";
import {
  chainGateway,
  ChainGatewayError,
  type ChainIdentity,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import {
  prepareProfileReplace,
  readCurrentProfile,
} from "@/lib/chain-identity/profileSave";

jest.mock("@/lib/chain-identity/drip", () => ({ requestDrip: jest.fn() }));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  submitAndAwait: jest.fn(),
}));
let mockRule = 6;

// Rule version 6: an identity pays for the changes signed for it.
jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => mockRule,
}));
jest.mock("@/lib/chain-identity/profileSave", () => ({
  ...jest.requireActual("@/lib/chain-identity/profileSave"),
  readCurrentProfile: jest.fn(),
  prepareProfileReplace: jest.fn(),
}));

jest.mock("@/lib/identity-content/publication", () => ({
  profileCapabilities: jest.fn(async () => ({ images: true, documents: true })),
  checkCurrentProfile: jest.fn(),
  pinProfile: jest.fn(),
  pinImage: jest.fn(),
}));
jest.mock("@/lib/identity-content/prepareImage", () => ({
  prepareImage: async () => ({
    arrayBuffer: async () => new Uint8Array([42]).buffer,
  }),
}));
jest.mock("@/hooks/useObjectUrl", () => ({
  useObjectUrl: (blob: Blob | null) => (blob ? "blob:fixture" : null),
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
    "Your current details couldn't be read, so they can't be changed yet. Try again in a minute.",
  ],
])("says why it can't save (%s) and keeps save off", async (code, text) => {
  (readCurrentProfile as jest.Mock).mockRejectedValue(
    new ChainGatewayError(503, code, "refused")
  );
  renderProfile();
  expect(
    await screen.findByText(text, {}, { timeout: 5_000 })
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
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

it("saves the chosen classification and statement type with their network keys", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: null,
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    () => new Promise(() => undefined)
  );
  renderProfile();
  const classification = screen.getByRole("button", {
    name: "Classification Not set",
  });
  await waitFor(() => expect(classification).toBeEnabled());
  fireEvent.click(classification);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Pseudonym" }));
  expect(classification).toHaveTextContent("Pseudonym");
  const type = screen.getByRole("button", { name: "Statement type X" });
  for (const picker of [classification, type]) {
    expect(picker).toHaveClass("tw-text-start", "tw-ps-3.5", "tw-pe-10");
    expect(picker.querySelector("svg")).toHaveClass("tw-end-3.5");
  }
  fireEvent.click(type);
  const social = await screen.findByRole("group", {
    name: "Social media accounts",
  });
  fireEvent.click(within(social).getByRole("menuitem", { name: "GitHub" }));
  fireEvent.change(screen.getByLabelText("Account or link"), {
    target: { value: "tester" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add to draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  const fields = (prepareProfileReplace as jest.Mock).mock.calls[0][1] as Map<
    string,
    string
  >;
  expect(fields.get("classification")).toBe("PSEUDONYM");
  expect(fields.get("statement.SOCIAL_MEDIA_ACCOUNT.GITHUB.0")).toBe("tester");
});

it.each([
  [
    "Instagram",
    "https://www.instagram.com/tester",
    "SOCIAL_MEDIA_ACCOUNT.INSTAGRAM",
  ],
  ["Substack", "https://tester.substack.com/", "SOCIAL_MEDIA_ACCOUNT.SUBSTACK"],
  ["Threads", "https://www.threads.net/@tester", "CONTACT.WEBSITE"],
  ["OpenSea", "https://opensea.io/tester", "NFT_ACCOUNTS.OPENSEA"],
])(
  "adds %s only to the network draft and keeps the existing review step",
  async (name, url, path) => {
    (readCurrentProfile as jest.Mock).mockResolvedValue({
      doc: {
        principal: identity.principalId,
        version: 3,
        prev: "0x",
        fields: new Map([[`statement.${path}.0`, "prior"]]),
      },
      unreadable: false,
    });
    (prepareProfileReplace as jest.Mock).mockImplementation(
      () => new Promise(() => undefined)
    );
    renderProfile();
    const type = screen.getByRole("button", { name: "Statement type X" });
    await waitFor(() => expect(type).toBeEnabled());
    fireEvent.click(type);
    fireEvent.click(await screen.findByRole("menuitem", { name }));
    fireEvent.change(screen.getByLabelText("Account or link"), {
      target: { value: url },
    });
    fireEvent.change(screen.getByLabelText("Comment (optional)"), {
      target: { value: "Portfolio" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add to draft" }));
    expect(prepareProfileReplace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalledTimes(1));
    const fields = (prepareProfileReplace as jest.Mock).mock.calls[0][1] as Map<
      string,
      string
    >;
    expect(fields.get(`statement.${path}.0`)).toBe("prior");
    expect(fields.get(`statement.${path}.1`)).toBe(url);
    expect(fields.get(`statement.${path}.1.comment`)).toBe("Portfolio");
    expect(submitAndAwait).not.toHaveBeenCalled();
  }
);

const bannerCid = contentCidOf(new Uint8Array([42])).text;

function renderBanner(banner1: string, banner2?: string) {
  const fields = new Map([["banner1", banner1]]);
  if (banner2) fields.set("banner2", banner2);
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: { principal: identity.principalId, version: 3, prev: "0x", fields },
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    () => new Promise(() => undefined)
  );
  renderProfile();
}

async function savedBanner() {
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalledTimes(1));
  return Object.fromEntries(
    jest.mocked(prepareProfileReplace).mock.calls[0]![1]
  );
}

it.each([1, 2])(
  "replaces a banner image when color %i is picked first",
  async (slot) => {
    renderBanner(bannerCid);
    await screen.findByRole("button", { name: "Remove network banner" });
    const image = screen.getByRole("tab", { name: "Image", selected: true });
    const gradient = screen.getByRole("tab", { name: "Gradient" });
    expect(screen.getByRole("tablist", { name: "Banner" })).toBeVisible();
    fireEvent.keyDown(image, { key: "ArrowLeft" });
    expect(gradient).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Gradient" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(`Banner color ${slot}`), {
      target: { value: "#112233" },
    });
    fireEvent.keyDown(gradient, { key: "ArrowRight" });
    expect(image).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Remove network banner" })
    ).toBeNull();
    expect(await savedBanner()).toEqual(
      slot === 1 ? { banner1: "#112233" } : { banner1: "", banner2: "#112233" }
    );
  }
);

it("keeps a chosen image across tabs and saves it in place of both colors", async () => {
  renderBanner("#112233", "#224466");
  await waitFor(() =>
    expect(screen.getByLabelText("Banner color 1")).toHaveValue("#112233")
  );
  const gradient = screen.getByRole("tab", {
    name: "Gradient",
    selected: true,
  });
  const image = screen.getByRole("tab", { name: "Image" });
  expect(screen.getByLabelText("Banner image")).not.toBeVisible();
  fireEvent.click(image);
  const input = screen.getByLabelText<HTMLInputElement>("Banner image");
  expect(input).toHaveAccessibleName("Banner image");
  const slot = () =>
    Array.from(input.labels ?? []).find(
      (label) => label.getAttribute("aria-hidden") === "true"
    );
  expect(slot()).toBeVisible();
  expect(slot()?.style.backgroundImage).toBe("");
  const choose = () =>
    fireEvent.change(input, {
      target: { files: [new File([], "banner.png")] },
    });
  choose();
  const discard = await screen.findByRole("button", {
    name: "Discard preview",
  });
  expect(slot()?.style.backgroundImage).toContain("blob:fixture");
  expect(screen.getByRole("img", { name: "Banner image" })).toBeVisible();
  expect(input).toHaveAccessibleName("Banner image");
  expect(
    screen.getByText(/Uploading makes this still image public/)
  ).toBeVisible();
  fireEvent.click(discard);
  expect(screen.queryByRole("img", { name: "Banner image" })).toBeNull();
  expect(slot()?.style.backgroundImage).toBe("");
  expect(pinImage).not.toHaveBeenCalled();
  choose();
  const upload = await screen.findByRole("button", {
    name: "Upload banner to IPFS",
  });
  fireEvent.click(gradient);
  expect(upload).not.toBeVisible();
  expect(screen.getByLabelText("Banner color 2")).toHaveValue("#224466");
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  fireEvent.click(image);
  expect(upload).toBeVisible();
  expect(slot()?.style.backgroundImage).toContain("blob:fixture");
  expect(pinImage).not.toHaveBeenCalled();
  jest.mocked(pinImage).mockResolvedValueOnce(bannerCid);
  fireEvent.click(upload);
  expect(image).toBeDisabled();
  expect(gradient).toBeDisabled();
  await screen.findByRole("button", { name: "Remove network banner" });
  expect(pinImage).toHaveBeenCalledTimes(1);
  fireEvent.click(gradient);
  expect(
    screen.queryAllByRole("button", { name: /Clear banner color/ })
  ).toHaveLength(0);
  fireEvent.click(image);
  expect(
    screen.getByRole("button", { name: "Remove network banner" })
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Discard preview" })).toBeNull();
  expect(await savedBanner()).toEqual({ banner1: bannerCid, banner2: "" });
});

it("keeps only color controls after removing an image when uploads are unavailable", async () => {
  jest
    .mocked(profileCapabilities)
    .mockResolvedValueOnce({ images: false, documents: true });
  renderBanner(bannerCid);
  const remove = await screen.findByRole("button", {
    name: "Remove network banner",
  });
  expect(
    screen.getByRole("tab", { name: "Image", selected: true })
  ).toBeVisible();
  expect(screen.queryByLabelText("Banner image")).toBeNull();
  fireEvent.click(remove);
  expect(screen.queryByRole("tablist", { name: "Banner" })).toBeNull();
  expect(screen.getByLabelText("Banner color 1")).toBeEnabled();
  expect(screen.getByLabelText("Banner color 2")).toBeEnabled();
  expect(await savedBanner()).toEqual({ banner1: "" });
});

it("picks the banner colours with a colour picker, the hex kept only as its value", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["banner1", "#1F3A8A"]]),
    },
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    () => new Promise(() => undefined)
  );
  renderProfile();
  const first = await screen.findByLabelText("Banner color 1");
  const second = screen.getByLabelText("Banner color 2");
  await waitFor(() => expect(first).toHaveValue("#1f3a8a"));
  expect(first).toHaveAttribute("type", "color");
  expect(second).toHaveAttribute("type", "color");
  // No hex as text on the form; the unset colour says so.
  expect(screen.queryByText(/#1f3a8a/i)).not.toBeInTheDocument();
  expect(second).toHaveAccessibleDescription("Not set");
  const save = screen.getByRole("button", { name: "Save details" });
  // The saved colour picked again is no change.
  fireEvent.change(first, { target: { value: "#1f3a8a" } });
  expect(save).toBeDisabled();
  fireEvent.change(second, { target: { value: "#223344" } });
  expect(save).toBeEnabled();
  expect(second).not.toHaveAccessibleDescription();
  fireEvent.click(save);
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  const fields = (prepareProfileReplace as jest.Mock).mock.calls[0][1] as Map<
    string,
    string
  >;
  expect(Object.fromEntries(fields)).toEqual({
    banner1: "#1F3A8A",
    banner2: "#223344",
  });
});

it("takes a banner colour off with Clear, and saves the field empty", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map([["banner1", "#1F3A8A"]]),
    },
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    () => new Promise(() => undefined)
  );
  renderProfile();
  const first = await screen.findByLabelText("Banner color 1");
  const second = screen.getByLabelText("Banner color 2");
  await waitFor(() => expect(first).toHaveValue("#1f3a8a"));
  const save = screen.getByRole("button", { name: "Save details" });
  // Only a colour that is set has Clear.
  expect(
    screen.queryByRole("button", { name: "Clear banner color 2" })
  ).not.toBeInTheDocument();
  // A colour picked here and cleared again is no change.
  fireEvent.change(second, { target: { value: "#223344" } });
  expect(save).toBeEnabled();
  // A missing Clear fails as a count, not as a throw.
  expect(
    screen.queryAllByRole("button", { name: "Clear banner color 2" })
  ).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Clear banner color 2" }));
  expect(second).toHaveAccessibleDescription("Not set");
  // Clear goes away with the colour, so focus moves to its swatch.
  expect(second).toHaveFocus();
  expect(save).toBeDisabled();
  const clear = screen.getByRole("button", { name: "Clear banner color 1" });
  expect(clear).toHaveTextContent("Clear");
  fireEvent.click(clear);
  expect(first).toHaveAccessibleDescription("Not set");
  expect(first).toHaveFocus();
  expect(
    screen.queryByRole("button", { name: "Clear banner color 1" })
  ).not.toBeInTheDocument();
  expect(save).toBeEnabled();
  fireEvent.click(save);
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  const fields = (prepareProfileReplace as jest.Mock).mock.calls[0][1] as Map<
    string,
    string
  >;
  expect(Object.fromEntries(fields)).toEqual({ banner1: "" });
});

it("keeps save off until a field differs from the saved profile: it would still cost a fee", async () => {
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
  fireEvent.change(website, { target: { value: "https://b.test" } });
  expect(save).toBeEnabled();
  // Typed back to what is saved: nothing to save again.
  fireEvent.change(website, { target: { value: "https://a.test" } });
  expect(save).toBeDisabled();
  // The save trims each edit, so spaces alone are no change either. These
  // fail as a value, not as a bare "not disabled".
  fireEvent.change(website, { target: { value: " https://a.test " } });
  expect(save).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("About"), { target: { value: "  " } });
  expect(save).toHaveProperty("disabled", true);
});

it("says the wallet signs when the fee is above what this browser's key signs on its own", async () => {
  const confirmSign = jest.fn(() => new Promise(() => undefined));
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
        signer: { keyType: 1, sign: confirmSign },
      };
    }
  );
  renderProfile();
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("https://a.test"));
  fireEvent.change(website, { target: { value: "https://b.test" } });
  const classification = screen.getByLabelText("Classification");
  fireEvent.click(classification);
  expect(classification).toHaveAttribute("aria-expanded", "true");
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
  expect(website).toBeDisabled();
  expect(classification).toBeDisabled();
  expect(classification).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByLabelText("Statement type")).toBeDisabled();
  const confirm = screen.getByRole("button", { name: "Sign with wallet" });
  expect(confirm).toBeEnabled();
  const cancel = screen.getByRole("button", { name: "Cancel" });
  expect(cancel).toBeEnabled();
  fireEvent.click(cancel);
  expect(website).toBeEnabled();
  expect(confirm).not.toBeInTheDocument();
  expect(classification).toBeEnabled();
  expect(classification).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByLabelText("Statement type")).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  await waitFor(() => expect(confirmSign).toHaveBeenCalledTimes(1));
});

it("preserves unedited statements and requires separate opt-in to pin", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      fields: new Map([
        ["statement.CONTACT.EMAIL.0", "alice@example.test"],
        ["statement.CONTACT.EMAIL.0.comment", "work"],
        ["statement.NFT_ACCOUNTS.LINK.2", "art.example"],
        ["cms.archive", "archive"],
      ]),
    },
    unreadable: false,
  });
  renderProfile();
  const pin = await screen.findByRole("checkbox", { name: /Also pin/ });
  expect(pin).not.toBeChecked();
  fireEvent.click(
    await screen.findByRole("button", { name: "Remove alice@example.test" })
  );
  fireEvent.change(screen.getByLabelText("Account or link"), {
    target: { value: "northlight" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add to draft" }));
  expect(prepareProfileReplace).not.toHaveBeenCalled();
  fireEvent.click(pin);
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  const [, fields, options] = (prepareProfileReplace as jest.Mock).mock
    .calls[0];
  expect(Object.fromEntries(fields)).toEqual({
    "statement.CONTACT.EMAIL.0": "",
    "statement.CONTACT.EMAIL.0.comment": "",
    "statement.NFT_ACCOUNTS.LINK.2": "art.example",
    "cms.archive": "archive",
    "statement.SOCIAL_MEDIA_ACCOUNT.X.0": "northlight",
  });
  expect(options.pin).toEqual(expect.any(Function));
});

it("never overwrites an unreadable document", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: null,
    unreadable: true,
  });
  renderProfile();
  expect(await screen.findByText(/could not be verified/)).toBeVisible();
  expect(screen.getByLabelText("About")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
});

it("does not sign or store an invalid website", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: null,
    unreadable: false,
  });
  renderProfile();
  const website = screen.getByLabelText("Website");
  await waitFor(() => expect(website).toBeEnabled());
  fireEvent.change(website, { target: { value: "javascript:alert(1)" } });
  expect(screen.getByRole("alert")).toHaveTextContent("Enter an http");
  expect(website).toBeInvalid();
  expect(website).toHaveAccessibleDescription(/Enter an http/);
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  expect(prepareProfileReplace).not.toHaveBeenCalled();
});

function renderWith(fields: Record<string, string>) {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: {
      principal: identity.principalId,
      version: 3,
      prev: "0x",
      fields: new Map(Object.entries(fields)),
    },
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockImplementation(
    () => new Promise(() => undefined)
  );
  renderProfile();
}

it.each([false, true])(
  "keeps text editable without image uploads and respects document pinning (%s)",
  async (documents) => {
    jest
      .mocked(profileCapabilities)
      .mockResolvedValueOnce({ images: false, documents });
    renderWith({ bio: "Original bio" });
    const about = await screen.findByDisplayValue("Original bio");
    expect(
      screen.getByText(/Network image uploads are unavailable/)
    ).toBeVisible();
    expect(screen.queryByLabelText("Identity picture")).toBeNull();
    expect(screen.queryByLabelText("Banner image")).toBeNull();
    expect(screen.getByLabelText("Banner color 1")).toBeEnabled();
    const pin = screen.queryByRole("checkbox", { name: /Also pin/ });
    if (documents) {
      expect(pin).toBeEnabled();
      expect(pin).not.toBeChecked();
    } else {
      expect(pin).not.toBeInTheDocument();
    }

    fireEvent.change(about, { target: { value: "Revised bio" } });
    expect(screen.getByRole("button", { name: "Save details" })).toBeEnabled();
    expect(pinImage).not.toHaveBeenCalled();
    expect(prepareProfileReplace).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  }
);

const REFUSED_FIELDS = {
  website: "example.org",
  avatar: "https://example.com/a.png",
  banner1: "red",
  banner2: "blue",
};

it("saves another edit over refused values it didn't touch", async () => {
  renderWith(REFUSED_FIELDS);
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("example.org"));
  fireEvent.change(screen.getByLabelText("About"), { target: { value: "gm" } });
  expect(website).toBeValid();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(await savedBanner()).toEqual({ ...REFUSED_FIELDS, bio: "gm" });
});

it("saves a refused website emptied, and lets it be typed back unchanged", async () => {
  renderWith({ website: "example.org" });
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toHaveValue("example.org"));
  const save = screen.getByRole("button", { name: "Save details" });
  fireEvent.change(website, { target: { value: "https:evil.com" } });
  expect(website).toBeInvalid();
  expect(save).toBeDisabled();
  fireEvent.change(website, { target: { value: "example.org" } });
  expect(website).toBeValid();
  expect(save).toBeDisabled();
  fireEvent.change(website, { target: { value: " " } });
  expect(website).toBeValid();
  expect(await savedBanner()).toEqual({ website: "" });
});

it.each([
  ["Identity picture", "Upload picture to IPFS"],
  ["Banner image", "Upload banner to IPFS"],
])("shows a refused value for %s and keeps save off", async (label, upload) => {
  renderWith({});
  const input = await screen.findByLabelText(label);
  await waitFor(() => expect(input).toBeEnabled());
  jest.mocked(pinImage).mockResolvedValueOnce("https://example.com/a.png");
  if (label === "Banner image") {
    fireEvent.click(screen.getByRole("tab", { name: "Image" }));
  }
  fireEvent.change(input, { target: { files: [new File([], "a.png")] } });
  fireEvent.click(await screen.findByRole("button", { name: upload }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "6529 could not verify the upload"
  );
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription(
    /6529 could not verify the upload.*Choose a PNG/
  );
  expect(screen.queryByText(/Image stored\./)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  expect(prepareProfileReplace).not.toHaveBeenCalled();
  const remove =
    label === "Banner image"
      ? "Remove network banner"
      : "Remove network picture";
  fireEvent.click(screen.getByRole("button", { name: remove }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(input).toBeValid();
  expect(input).toHaveAccessibleDescription(/Choose a PNG/);
});

it("locks both image selectors and saving throughout an upload", async () => {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: null,
    unreadable: false,
  });
  let finish!: (cid: string) => void;
  const upload = new Promise<string>((resolve) => {
    finish = resolve;
  });
  jest
    .mocked(pinImage)
    .mockImplementationOnce((ctx) => upload.finally(ctx.onStoreEnd));
  renderProfile();
  const avatar = await screen.findByLabelText("Identity picture");
  const banner = screen.getByLabelText("Banner image");
  fireEvent.change(screen.getByLabelText("About"), {
    target: { value: "hello" },
  });
  fireEvent.change(avatar, { target: { files: [new File([], "test.png")] } });
  const publish = await screen.findByRole("button", {
    name: "Upload picture to IPFS",
  });
  expect(pinImage).not.toHaveBeenCalled();
  fireEvent.click(publish);
  await waitFor(() => expect(pinImage).toHaveBeenCalledTimes(1));
  expect(avatar).toBeDisabled();
  expect(banner).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  await act(async () => {
    finish(bannerCid);
    await upload;
  });
  expect(avatar).toBeDisabled();
  expect(banner).toBeDisabled();
  expect(screen.getByText(/Wait 10 seconds between uploads/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Save details" })).toBeEnabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /Also pin/ }));
  expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  expect(prepareProfileReplace).not.toHaveBeenCalled();
});

const HELP = "Get $fake6529";
const refreshBalance = jest.fn();
const txId = `0x${"f1".repeat(32)}` as const;
const owner = { ...identity, wallets: [WALLET], anchor: WALLET };

it.each([
  { final: true, change: "none", notify: true },
  { final: false, change: "document", notify: true },
  { final: false, change: "wallet", notify: false },
  { final: false, change: "wallet round trip", notify: false },
  { final: false, change: "identity", notify: false },
  { final: false, change: "unmount", notify: false },
])(
  "reports an included save only to the same owner after fee review and signing ($change)",
  async ({ final, change, notify }) => {
    const onChanged = jest.fn();
    const onSaved = jest.fn();
    const sign = jest
      .fn()
      .mockRejectedValueOnce(new Error("User rejected the request"))
      .mockResolvedValue("0x5151");
    const included = Promise.withResolvers<ChainTxStatus>();
    jest.mocked(submitAndAwait).mockReturnValueOnce(included.promise);
    jest
      .mocked(readCurrentProfile)
      .mockResolvedValue({ doc: null, unreadable: false });
    (prepareProfileReplace as jest.Mock).mockResolvedValue({
      draft: { txId, fee: { maxFee: "1000000000000" } },
      signer: { keyType: 1, sign },
    });
    const form = (profile: ChainIdentity, wallet: `0x${string}` = WALLET) => (
      <ChainIdentityProfile
        embedded
        wallet={wallet}
        config={{} as Config}
        identity={profile}
        sessionKey={null}
        onChanged={onChanged}
        onSaved={onSaved}
      />
    );
    const view = render(form(identity));
    const about = screen.getByLabelText("About");
    await waitFor(() => expect(about).toBeEnabled());
    fireEvent.change(about, { target: { value: "New bio" } });
    const save = screen.getByRole("button", { name: "Save details" });
    fireEvent.click(save);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(sign).not.toHaveBeenCalled();
    expect(about).toHaveValue("New bio");
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(save);
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You declined in your wallet. Nothing changed."
    );
    expect(about).toHaveValue("New bio");
    expect(save).toBeEnabled();
    expect(submitAndAwait).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(save);
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    expect(
      await screen.findByText("Waiting for the 6529 Network.")
    ).toBeVisible();
    expect(save).toHaveAttribute("aria-busy", "true");
    expect(sign).toHaveBeenCalledTimes(2);
    expect(submitAndAwait).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    if (change === "document") {
      view.rerender(
        form({
          ...identity,
          profile: { docCid: txId, version: 4, updatedHeight: 71 },
        })
      );
      expect(about).not.toBeInTheDocument();
    } else if (change === "wallet" || change === "wallet round trip") {
      view.rerender(
        form(identity, "0x00000000000000000000000000000000000000bb")
      );
      if (change === "wallet round trip") view.rerender(form(identity));
    } else if (change === "identity") {
      view.rerender(form({ ...identity, principalId: txId }));
    } else if (change === "unmount") {
      view.unmount();
    }
    await act(async () =>
      included.resolve({ status: "in_block", final, height: 7 })
    );
    expect(onSaved).toHaveBeenCalledTimes(notify ? 1 : 0);
    if (notify) expect(onSaved).toHaveBeenCalledWith(final);
    expect(onChanged).toHaveBeenCalledTimes(1);
  }
);

const refused = (detail: string) =>
  new ChainGatewayError(422, "inadmissible", "0x0305 FEE_UNCOVERED" + detail);

function editing(principal = owner) {
  return (
    <ChainIdentityProfile
      wallet={WALLET}
      config={{} as Config}
      identity={principal}
      sessionKey={null}
      onChanged={jest.fn()}
      refreshFeeBalance={refreshBalance}
    />
  );
}

async function refusedSave() {
  (readCurrentProfile as jest.Mock).mockResolvedValue({
    doc: null,
    unreadable: false,
  });
  (prepareProfileReplace as jest.Mock).mockRejectedValue(refused(", detail 0"));
  const page = render(editing());
  const website = await screen.findByLabelText("Website");
  await waitFor(() => expect(website).toBeEnabled());
  fireEvent.change(website, { target: { value: "https://new.test" } });
  const input = screen.getByLabelText("Identity picture");
  fireEvent.change(input, { target: { files: [new File([], "preview.png")] } });
  await screen.findByRole("button", { name: "Upload picture to IPFS" });
  const save = screen.getByRole("button", { name: "Save details" });
  fireEvent.click(save);
  const request = await screen.findByRole("button", { name: HELP });
  expect(requestDrip).not.toHaveBeenCalled();
  return { page, input, website, request, save };
}

describe("a profile save short of wallet funds", () => {
  beforeEach(() => {
    mockRule = 17;
  });
  afterEach(() => {
    mockRule = 6;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("offers only an explicit balance refusal for this signing wallet", () => {
    const shortage = refused(", detail 0: fee not covered");
    const other = { ...owner, anchor: "0x01" as const };
    expect(profileWalletShort(shortage, 17, owner.anchor, owner, true)).toBe(
      true
    );
    expect(profileWalletShort(shortage, 17, owner.anchor, other, true)).toBe(
      false
    );
    expect(profileWalletShort(shortage, 17, owner.anchor, other, false)).toBe(
      true
    );
    expect(profileWalletShort(shortage, null, WALLET, owner, false)).toBe(
      false
    );
    expect(profileWalletShort(shortage, 6, WALLET, owner, false)).toBe(false);
    expect(
      profileWalletShort(shortage, 17, WALLET, { ...owner, wallets: [] }, false)
    ).toBe(false);
    expect(profileWalletShort(shortage, 17, WALLET, {}, false)).toBe(false);
    expect(
      profileWalletShort(shortage, 17, WALLET, { wallets: [WALLET] }, true)
    ).toBe(false);
    for (const detail of [
      "",
      ", detail 1",
      ", detail 17104896",
      ", detail 17629184",
    ]) {
      expect(
        profileWalletShort(refused(detail), 17, WALLET, owner, false)
      ).toBe(false);
    }
  });

  it("keeps the edits and preview through inclusion, rollback, then finality", async () => {
    jest.mocked(requestDrip).mockResolvedValue({ kind: "sent", txId });
    const tx = jest
      .spyOn(chainGateway, "getTx")
      .mockResolvedValueOnce({ status: "in_block", height: 20, block: txId })
      .mockResolvedValueOnce({
        status: "in_block",
        height: 20,
        block: `0x${"21".repeat(32)}`,
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ status: "final", height: 21, block: txId });
    const { website, input, request, save } = await refusedSave();
    jest.useFakeTimers();
    await act(async () => {
      fireEvent.click(request);
    });
    expect(requestDrip).toHaveBeenCalledWith(
      {},
      WALLET,
      expect.any(AbortSignal)
    );
    expect(screen.getByText(/block includes the transfer/)).toBeVisible();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(refreshBalance).toHaveBeenCalledTimes(2);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.queryByText(/block includes the transfer/)).toBeNull();
    expect(screen.getByText(/Waiting for a block/)).toBeVisible();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByText(/transfer is final/)).toBeVisible();
    expect(tx).toHaveBeenCalledTimes(4);
    expect(refreshBalance).toHaveBeenCalledTimes(4);
    expect(website).toHaveValue("https://new.test");
    expect(
      screen.getByLabelText("Identity picture", { selector: "input" })
    ).toBe(input);
    expect(screen.getByRole("img", { name: "Identity picture" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Upload picture to IPFS" })
    ).toBeVisible();
    expect(pinImage).not.toHaveBeenCalled();
    expect(prepareProfileReplace).toHaveBeenCalledTimes(1);
    expect(requestDrip).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.click(save);
    });
    expect(prepareProfileReplace).toHaveBeenCalledTimes(2);
    expect(requestDrip).toHaveBeenCalledTimes(1);
  });

  it.each(["already", "limited", "unavailable"] as const)(
    "keeps the editor open on %s",
    async (kind) => {
      jest.mocked(requestDrip).mockResolvedValue({ kind });
      const { website, request } = await refusedSave();
      await act(async () => {
        fireEvent.click(request);
      });
      expect(screen.queryByRole("button", { name: HELP })).toBeNull();
      expect(document.activeElement).toHaveAttribute("role", "status");
      expect(website).toHaveValue("https://new.test");
      expect(requestDrip).toHaveBeenCalledTimes(1);
    }
  );

  it("leaves refusal and retry under the user's control after a declined signature", async () => {
    jest.mocked(requestDrip).mockRejectedValue({ code: 4001 });
    const { website, request } = await refusedSave();
    fireEvent.click(request);
    expect(
      await screen.findByText(/You declined in your wallet/)
    ).toBeVisible();
    expect(website).toHaveValue("https://new.test");
    expect(request).toBeEnabled();
    expect(requestDrip).toHaveBeenCalledTimes(1);
    expect(prepareProfileReplace).toHaveBeenCalledTimes(1);
  });

  it("keeps a network failure distinct from a wallet decline", async () => {
    jest.mocked(requestDrip).mockRejectedValue(new TypeError("fetch failed"));
    const { request } = await refusedSave();
    request.focus();
    fireEvent.click(request);
    expect(await screen.findByText(/Something went wrong/)).toHaveFocus();
    expect(screen.queryByText(/You declined in your wallet/)).toBeNull();
    expect(request).toBeEnabled();
  });

  it.each<[ChainTxStatus, RegExp]>([
    [{ status: "failed", final: false }, /Waiting for a block/],
    [{ status: "failed", final: true }, /The transfer failed/],
    [{ status: "final", height: 42 }, /confirm the transfer/],
    [{ status: "pending" }, /Waiting for a block/],
  ])("does not present %j as included", async (result, expected) => {
    jest.mocked(requestDrip).mockResolvedValue({ kind: "sent", txId });
    jest.spyOn(chainGateway, "getTx").mockResolvedValue(result);
    const { request } = await refusedSave();
    request.focus();
    await act(async () => {
      fireEvent.click(request);
    });
    expect(screen.getByText(expected)).toHaveFocus();
    expect(screen.queryByText(/block includes the transfer/)).toBeNull();
    expect(refreshBalance).not.toHaveBeenCalled();
  });

  it("discards a late response on an identity switch", async () => {
    let finish!: () => void;
    jest.mocked(requestDrip).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ kind: "sent", txId });
        })
    );
    const tx = jest.spyOn(chainGateway, "getTx").mockResolvedValue(null);
    const { page, request } = await refusedSave();
    request.focus();
    fireEvent.click(request);
    expect(screen.getByText("Check your wallet.")).toHaveFocus();
    const signal = jest.mocked(requestDrip).mock.calls[0]?.[2];
    page.rerender(editing({ ...owner, principalId: "0x1234" }));
    expect(signal?.aborted).toBe(true);
    await act(async () => {
      finish();
    });
    expect(tx).not.toHaveBeenCalled();
    expect(screen.queryByText(/https:\/\/new.test/)).toBeNull();
    expect(screen.queryByDisplayValue("https://new.test")).toBeNull();
  });
});
