import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { ImageConfigContext } from "next/dist/shared/lib/image-config-context.shared-runtime";
import { imageConfigDefault } from "next/dist/shared/lib/image-config";
import { XtdhGrantDetailsPanel } from "@/components/xtdh/received/collection-tokens/token-contributors/subcomponents/XtdhGrantDetailsPanel";
import type { ApiXTdhGrant } from "@/generated/models/ApiXTdhGrant";
import { useXtdhGrantQuery } from "@/hooks/useXtdhGrantQuery";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

jest.mock("@/hooks/useXtdhGrantQuery", () => ({
  useXtdhGrantQuery: jest.fn(),
}));

jest.mock(
  "@/components/user/xtdh/granted-list/subcomponents/UserPageXtdhGrantListItem/subcomponents",
  () => ({
    GrantListItemContainer: ({ children }: { children: ReactNode }) => (
      <div>{children}</div>
    ),
    StatusBadge: () => null,
    GrantExpiryBadge: () => null,
    GrantDetailsRow: () => null,
    GrantTokensPanel: () => null,
  })
);

const CID = EXAMPLE_PICTURE_CID;

function grantWithPicture(pfp: string | null): ApiXTdhGrant {
  return {
    id: "grant-1",
    grantor: {
      handle: "alice",
      pfp,
      primary_address: "0x1111111111111111111111111111111111111111",
    },
    target_chain: "ETHEREUM_MAINNET",
    target_contract: "0x2222222222222222222222222222222222222222",
    target_tokens_count: 1,
    valid_from: null,
    valid_to: null,
    rate: 10,
    status: "GRANTED",
  } as unknown as ApiXTdhGrant;
}

function renderPanel(pfp: string | null) {
  jest.mocked(useXtdhGrantQuery).mockReturnValue({
    grant: grantWithPicture(pfp),
    isLoading: false,
    isError: false,
    errorMessage: undefined,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useXtdhGrantQuery>);
  return render(
    <ImageConfigContext.Provider
      value={{
        ...imageConfigDefault,
        remotePatterns: [
          { protocol: "https", hostname: "media.6529.io", port: "" },
        ],
      }}
    >
      <XtdhGrantDetailsPanel grantId="grant-1" />
    </ImageConfigContext.Provider>
  );
}

describe("XtdhGrantDetailsPanel grantor picture", () => {
  it("loads an ipfs:// picture through the media resolver", () => {
    renderPanel(`ipfs://${CID}`);
    const url = new URL(
      screen.getByAltText("alice").getAttribute("src")!,
      "http://localhost"
    );
    expect(url.pathname).toBe("/_next/image");
    expect(url.searchParams.get("url")).toBe(
      `https://media.6529.io/ipfs/${CID}`
    );
  });

  it("shows an inline picture as it is", () => {
    const inline = "data:image/png;base64,iVBORw0KGgo=";
    renderPanel(inline);
    expect(screen.getByAltText("alice")).toHaveAttribute("src", inline);
  });

  it("shows an upper-case inline picture as an inline picture", () => {
    renderPanel("DATA:image/png;base64,iVBORw0KGgo=");
    expect(screen.getByAltText("alice")).toHaveAttribute(
      "src",
      "data:image/png;base64,iVBORw0KGgo="
    );
  });

  it("shows the placeholder for a picture it can't show", () => {
    renderPanel("ipfs://not-a-cid");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("?")).toBeInTheDocument();
  });
});
