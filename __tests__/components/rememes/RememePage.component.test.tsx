import { LocalizedRoute } from "@/components/i18n/LocalizedRoute";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { t } from "@/i18n/messages";
import { CookieConsentProvider } from "@/components/cookies/CookieConsentContext";
import RememePage from "@/components/rememes/RememePage";
import { TitleProvider, useTitleText } from "@/contexts/TitleContext";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) =>
    React.createElement("img", {
      ...props,
      alt: props.alt ?? "rememe-page-component",
    }),
}));
jest.mock("@/components/nft-image/RememeImage", () => ({
  __esModule: true,
  default: () => <div data-testid="rememe-image" />,
}));
jest.mock("@/components/nft-image/NFTImage", () => ({
  __esModule: true,
  default: () => <div data-testid="nft-image" />,
}));
jest.mock("@/components/address/Address", () => ({
  __esModule: true,
  default: (props: any) => <span>{props.wallets[0]}</span>,
}));
jest.mock("@/components/nothingHereYet/NothingHereYetSummer", () => ({
  __esModule: true,
  default: () => <div>Nothing here yet</div>,
}));
jest.mock("@/components/the-memes/ArtistProfileHandle", () => ({
  __esModule: true,
  default: () => <span>Artist profile handle</span>,
}));
jest.mock("@/components/dotLoader/DotLoader", () => ({
  __esModule: true,
  default: () => <div data-testid="loader" />,
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ platform: "web" }),
}));
jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: () => ({ profile: null, isLoading: false }),
}));
jest.mock("wagmi", () => ({ useEnsName: () => ({ data: "bob.eth" }) }));
jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <svg />,
}));

const fetchUrl = jest.fn();
const fetchAllPages = jest.fn();
jest.mock("@/services/6529api", () => ({
  fetchUrl: (...args: any[]) => fetchUrl(...args),
  fetchAllPages: (...args: any[]) => fetchAllPages(...args),
}));

const rememe = {
  id: "1",
  meme_references: [null, 1],
  metadata: { name: "Meme Name", description: "desc" },
  contract: "0xabc",
  deployer: "0x1",
  added_by: "0x2",
  token_uri: "uri",
  token_type: "ERC721",
  replicas: ["1", "2"],
  contract_opensea_data: {
    collectionName: null,
    externalUrl: null,
    twitterUsername: null,
  },
};

const referenceMeme = {
  id: 1,
  name: "Reference Meme",
  artist: "Alice",
  contract: "0xmemes",
};

beforeEach(() => {
  jest.clearAllMocks();
});

it("loads data and switches tabs", async () => {
  fetchUrl.mockResolvedValue({ data: [rememe] });
  fetchAllPages.mockResolvedValue([referenceMeme]);
  render(
    <CookieConsentProvider>
      <TitleProvider>
        <RememePage contract="0xabc" id="1" locale="de-DE" />
      </TitleProvider>
    </CookieConsentProvider>
  );

  await waitFor(() => expect(fetchUrl).toHaveBeenCalled());
  // Name from metadata should render
  await screen.findByText("Meme Name");
  expect(
    screen.getByRole("link", {
      name: t("de-DE", "rememes.detail.backLink.ariaLabel"),
    })
  ).toHaveAttribute("href", "/rememes?locale=de-DE");
  expect(
    screen.getByRole("link", {
      name: t("de-DE", "rememes.detail.replicas.link", { tokenId: 2 }),
    })
  ).toHaveAttribute("href", "/rememes/0xabc/2?locale=de-DE");

  await userEvent.click(
    screen.getByRole("button", {
      name: t("de-DE", "rememes.detail.tabs.metadata"),
    })
  );
  expect(
    screen.getByRole("button", {
      name: t("de-DE", "rememes.detail.tabs.metadata"),
    })
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    await screen.findByText(t("de-DE", "rememes.detail.tokenUri"))
  ).toBeInTheDocument();

  await userEvent.click(
    screen.getByRole("button", {
      name: t("de-DE", "rememes.detail.tabs.references"),
    })
  );
  expect(fetchAllPages).toHaveBeenCalledWith(
    expect.stringMatching(/&id=1$/),
    expect.objectContaining({ signal: expect.any(AbortSignal) })
  );
  expect(
    await screen.findByRole("link", {
      name: t("de-DE", "rememes.detail.references.card", {
        tokenId: 1,
        name: "Reference Meme",
      }),
    })
  ).toHaveAttribute("href", "/the-memes/1?locale=de-DE");
});

function TitleProbe() {
  const { title } = useTitleText();
  return <span data-testid="page-title" data-title={title} />;
}

function detailRoute(requestedLocale?: string) {
  return (
    <CookieConsentProvider>
      <TitleProvider>
        <TitleProbe />
        <LocalizedRoute requestedLocale={requestedLocale}>
          <RememePage contract="0xabc" id="1" />
        </LocalizedRoute>
      </TitleProvider>
    </CookieConsentProvider>
  );
}

it("retains loaded references as the display language changes", async () => {
  fetchUrl.mockResolvedValue({ data: [rememe] });
  fetchAllPages.mockResolvedValue([referenceMeme]);
  setLanguagePreference("fr-FR");
  try {
    const view = render(detailRoute("en-US"));
    await screen.findByText("Meme Name");
    expect(
      screen.getByRole("link", {
        name: t("en-US", "rememes.detail.backLink.ariaLabel"),
      })
    ).toHaveAttribute("href", "/rememes?locale=en-US");
    expect(
      screen.getByRole("link", {
        name: t("en-US", "rememes.detail.replicas.link", { tokenId: 2 }),
      })
    ).toHaveAttribute("href", "/rememes/0xabc/2?locale=en-US");
    await userEvent.click(
      screen.getByRole("button", {
        name: t("en-US", "rememes.detail.tabs.references"),
      })
    );
    const link = await screen.findByRole("link", {
      name: t("en-US", "rememes.detail.references.card", {
        tokenId: 1,
        name: "Reference Meme",
      }),
    });
    expect(link).toHaveAttribute("href", "/the-memes/1?locale=en-US");

    view.rerender(detailRoute());
    expect(link).toHaveAttribute("href", "/the-memes/1");
    act(() => setLanguagePreference("de-DE"));
    expect(link).toBeInTheDocument();
    expect(link).toHaveAccessibleName(
      t("de-DE", "rememes.detail.references.card", {
        tokenId: 1,
        name: "Reference Meme",
      })
    );
    expect(screen.getByTestId("page-title")).toHaveAttribute(
      "data-title",
      t("de-DE", "rememes.detail.browserTitle", { name: "Meme Name" })
    );
    expect(fetchUrl).toHaveBeenCalledTimes(1);
    expect(fetchAllPages).toHaveBeenCalledTimes(1);
  } finally {
    act(() => setLanguagePreference(null));
  }
});

it("encodes reserved route params before fetching the rememe", async () => {
  fetchUrl.mockResolvedValue({ data: [rememe] });
  fetchAllPages.mockResolvedValue([referenceMeme]);

  render(
    <CookieConsentProvider>
      <TitleProvider>
        <RememePage contract="collection/alpha" id="token#1" locale="de-DE" />
      </TitleProvider>
    </CookieConsentProvider>
  );

  await waitFor(() => expect(fetchUrl).toHaveBeenCalled());

  expect(fetchUrl.mock.calls[0]?.[0]).toContain(
    "contract=collection%2Falpha&id=token%231"
  );
});

describe("external links", () => {
  function renderRememe({
    externalUrl = null,
    tokenUri = rememe.token_uri,
  }: {
    readonly externalUrl?: string | null;
    readonly tokenUri?: string;
  } = {}) {
    fetchUrl.mockResolvedValue({
      data: [
        {
          ...rememe,
          token_uri: tokenUri,
          contract_opensea_data: {
            ...rememe.contract_opensea_data,
            externalUrl,
          },
        },
      ],
    });
    fetchAllPages.mockResolvedValue([]);
    return render(
      <CookieConsentProvider>
        <TitleProvider>
          <RememePage contract="0xabc" id="1" locale="de-DE" />
        </TitleProvider>
      </CookieConsentProvider>
    );
  }

  it("renders a javascript: external URL as plain text, not a link", async () => {
    const { container } = renderRememe({
      externalUrl: "javascript:alert(1)",
    });
    await screen.findByText("Meme Name");

    expect(screen.getByText("javascript:alert(1)")).toBeInTheDocument();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
  });

  it("renders a data: token URI as plain text, not a link", async () => {
    const dataUri = "data:text/html,<script>alert(2)</script>";
    const { container } = renderRememe({ tokenUri: dataUri });
    await screen.findByText("Meme Name");

    await userEvent.click(
      screen.getByRole("button", {
        name: t("de-DE", "rememes.detail.tabs.metadata"),
      })
    );
    await screen.findByText(t("de-DE", "rememes.detail.tokenUri"));

    expect(screen.getByText(dataUri)).toBeInTheDocument();
    expect(container.querySelector('a[href^="data:"]')).toBeNull();
  });

  it("resolves an ipfs token URI through the media resolver", async () => {
    const ipfsUri = "ipfs://QmYwAPJzv5CZsnAzt8auVZRnG1R8n4wqxW48UUfZo59SyY";
    renderRememe({ tokenUri: ipfsUri });
    await screen.findByText("Meme Name");

    await userEvent.click(
      screen.getByRole("button", {
        name: t("de-DE", "rememes.detail.tabs.metadata"),
      })
    );
    await screen.findByText(t("de-DE", "rememes.detail.tokenUri"));

    const href = screen.getByText(ipfsUri).closest("a")?.getAttribute("href");
    expect(href).toContain(
      "/ipfs/QmYwAPJzv5CZsnAzt8auVZRnG1R8n4wqxW48UUfZo59SyY"
    );
  });

  it("keeps https external URLs as links", async () => {
    renderRememe({ externalUrl: "https://example.com/collection" });
    await screen.findByText("Meme Name");

    expect(
      screen.getByText("https://example.com/collection").closest("a")
    ).toHaveAttribute("href", "https://example.com/collection");
  });
});
