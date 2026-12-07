import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ImgHTMLAttributes } from "react";
import DocumentationAccess from "@/components/artwork-documentation/DocumentationAccess";
import type { ApiArtworkDocumentationContext } from "@/generated/models/ApiArtworkDocumentationContext";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({
    unoptimized: _unoptimized,
    ...props
  }: ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => (
    <img {...props} />
  ),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/artwork-documentation/DocumentationAuthGate", () => ({
  __esModule: true,
  useDocumentationActor: () => ({
    actorKey: "artist-a",
    connectedProfile: { id: "artist-a" },
  }),
}));
jest.mock("@/components/utils/input/identity/IdentitySearch", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/lib/artwork-documentation/capabilities", () => ({
  mutationCapabilities: () => ({ manage_assignments: true }),
}));
jest.mock("@/services/api/artwork-documentation-api", () => ({
  getDocumentationGrants: jest.fn(async () => ({
    data: [{ id: "grant-1", subject_profile_id: "alice", revoked_at: null }],
  })),
  grantDocumentationAccess: jest.fn(),
  revokeDocumentationAccess: jest.fn(),
}));

let mockPfp: string | null = null;
jest.mock("@/services/api/identity-query", () => ({
  getIdentityQueryOptions: ({
    handleOrWallet,
  }: {
    handleOrWallet: string;
  }) => ({
    queryKey: ["identity", handleOrWallet],
    queryFn: async () => ({ handle: "alice", pfp: mockPfp }),
  }),
}));

function renderAccess(pfp: string | null) {
  mockPfp = pfp;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DocumentationAccess
        context={
          {
            id: "context-1",
            owner_profile_id: "artist-a",
            profile: {},
          } as unknown as ApiArtworkDocumentationContext
        }
      />
    </QueryClientProvider>
  );
}

describe("DocumentationAccess participant picture", () => {
  it("loads an ipfs:// picture through the media resolver", async () => {
    const { container } = renderAccess(`ipfs://${EXAMPLE_PICTURE_CID}`);
    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      `https://media.6529.io/ipfs/${EXAMPLE_PICTURE_CID}`
    );
  });

  it("shows an inline picture as it is", async () => {
    const inline = "data:image/png;base64,iVBORw0KGgo=";
    const { container } = renderAccess(inline);
    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("src", inline);
  });

  it("shows no picture for an address it can't show", async () => {
    const { container } = renderAccess("ipfs://not-a-cid");
    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
