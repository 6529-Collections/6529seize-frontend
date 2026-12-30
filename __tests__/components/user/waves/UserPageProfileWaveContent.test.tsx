import * as browserLocale from "@/hooks/useBrowserLocale";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import UserPageProfileWaveContent from "@/components/user/waves/UserPageProfileWaveContent";
import { useCurationOrder } from "@/hooks/useCurationOrder";

jest.mock("@/hooks/useCurationOrder", () => ({
  useCurationOrder: jest.fn(),
}));

jest.mock("@/components/brain/my-stream/curations/CurationOrganize", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock("@/components/user/waves/UserPageProfileWaveMasonry", () => ({
  __esModule: true,
  default: ({ curationId }: { readonly curationId: string }) => (
    <div data-testid="profile-curation-masonry">{curationId}</div>
  ),
}));

const useCurationOrderMock = useCurationOrder as jest.Mock;

const wave = { id: "wave-1" } as any;
const curation = { id: "curation-1", name: "Art" } as any;
const drop = {
  id: "drop-1",
  stableKey: "drop-1",
  parts: [],
  metadata: [],
} as any;

const renderContent = (
  props: Partial<React.ComponentProps<typeof UserPageProfileWaveContent>> = {}
) =>
  render(
    <UserPageProfileWaveContent
      isOrganizing={false}
      onDoneOrganizing={jest.fn()}
      canManageOwnOfficialWave={true}
      containerWidth={600}
      onCreateCuration={jest.fn()}
      onAddPost={jest.fn()}
      profileIdentity={{ id: "profile-1", handle: "alice" }}
      areCurationsError={false}
      areCurationsFetching={false}
      areCurationsLoading={false}
      hasLoadedCurations={true}
      onRetryCurations={jest.fn()}
      profileCuration={curation}
      wave={wave}
      {...props}
    />
  );

describe("UserPageProfileWaveContent", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows the localized empty message without owner actions on another profile", () => {
    jest.spyOn(browserLocale, "useBrowserLocale").mockReturnValue("fr-FR");
    renderContent({ profileCuration: null, canManageOwnOfficialWave: false });
    expect(
      screen.getByRole("heading", { name: "Aucune curation pour le moment" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ce profil n’a encore rien sélectionné ici.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  beforeEach(() => {
    useCurationOrderMock.mockReturnValue({
      dataUpdatedAt: 1,
      drops: [drop],
      fetchNextPage: jest.fn(),
      hasNextPage: false,
      isError: false,
      isFetching: false,
      isFetchingNextPage: false,
      isPlaceholderData: false,
      refetch: jest.fn(),
    });
  });

  it("does not render Add post inside the curation content", () => {
    renderContent();

    expect(
      screen.queryByRole("button", { name: "Add post" })
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("profile-curation-masonry")).toHaveTextContent(
      "curation-1"
    );
  });

  it("does not show Add post when the current viewer cannot manage the profile wave", () => {
    renderContent({ canManageOwnOfficialWave: false });

    expect(
      screen.queryByRole("button", { name: "Add post" })
    ).not.toBeInTheDocument();
  });

  it("does not show Add post in the empty selected curation state", () => {
    useCurationOrderMock.mockReturnValue({
      dataUpdatedAt: 1,
      drops: [],
      fetchNextPage: jest.fn(),
      hasNextPage: false,
      isError: false,
      isFetching: false,
      isFetchingNextPage: false,
      isPlaceholderData: false,
      refetch: jest.fn(),
    });

    renderContent();

    expect(
      screen.queryByRole("button", { name: "Add post" })
    ).not.toBeInTheDocument();
  });

  it("shows Create curation when the owner has no selected curation", () => {
    const onCreateCuration = jest.fn();

    renderContent({
      onCreateCuration,
      profileCuration: null,
    });

    fireEvent.click(screen.getByRole("button", { name: "Create curation" }));

    expect(onCreateCuration).toHaveBeenCalledTimes(1);
  });
});
