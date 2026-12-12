import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import GrantRepDialog from "@/components/user/rep/new-rep/GrantRepDialog";
import RepCategoryList from "@/components/user/rep/RepCategoryList";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiRepCategory } from "@/generated/models/ApiRepCategory";

// Each form's module records when it is first loaded.
let mockGrantFormLoaded = false;
let mockDetailsLoaded = false;

jest.mock("@/components/user/rep/new-rep/UserPageRepNewRep", () => {
  mockGrantFormLoaded = true;
  return { __esModule: true, default: () => <p>grant form</p> };
});

jest.mock("@/components/user/rep/RepCategoryDetails", () => {
  mockDetailsLoaded = true;
  return {
    __esModule: true,
    default: ({ category }: { readonly category: ApiRepCategory }) => (
      <p>details of {category.category}</p>
    ),
  };
});

jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({
    isOpen,
    children,
  }: {
    readonly isOpen: boolean;
    readonly children: React.ReactNode;
  }) => (isOpen ? <div role="dialog">{children}</div> : null),
}));

jest.mock("@/components/user/utils/rate/UserPageRateWrapper", () => ({
  __esModule: true,
  default: ({ children }: { readonly children: React.ReactNode }) => (
    <>{children}</>
  ),
}));

jest.mock("@/components/user/rep/RepCategoryPill", () => ({
  __esModule: true,
  default: ({
    category,
    onOpenContributors,
  }: {
    readonly category: ApiRepCategory;
    readonly onOpenContributors: (category: ApiRepCategory) => void;
  }) => (
    <button
      type="button"
      data-rep-tag={category.category}
      onClick={() => onOpenContributors(category)}
    >
      {category.category}
    </button>
  ),
}));

jest.mock("@/hooks/useMediaQuery", () => ({ useMediaQuery: () => true }));
jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => false,
}));

const profile = { id: "id-northlight", handle: "northlight" } as ApiIdentity;
const loading = () =>
  document.querySelector<HTMLElement>("[data-lazy-body-loading]");

describe("the Grant dialog's form", () => {
  it("holds the body's place with a spinner on the first open, and shows the form at once after", async () => {
    const { rerender } = render(
      <GrantRepDialog
        profile={profile}
        overview={null}
        isOpen={false}
        onClose={jest.fn()}
      />
    );
    // Nothing fetches the form before the dialog first opens.
    expect(mockGrantFormLoaded).toBe(false);

    rerender(
      <GrantRepDialog
        profile={profile}
        overview={null}
        isOpen={true}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByRole("dialog")).toContainElement(loading());
    expect(await screen.findByText("grant form")).toBeVisible();
    expect(loading()).toBeNull();

    rerender(
      <GrantRepDialog
        profile={profile}
        overview={null}
        isOpen={false}
        onClose={jest.fn()}
      />
    );
    rerender(
      <GrantRepDialog
        profile={profile}
        overview={null}
        isOpen={true}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByText("grant form")).toBeVisible();
    expect(loading()).toBeNull();
  });
});

describe("the category list's details", () => {
  const categories = [
    { category: "Curation", total_rep: 1200, contributor_count: 3 },
    { category: "Code", total_rep: 400, contributor_count: 1 },
  ] as unknown as ApiRepCategory[];

  it("are fetched on hovering the list, so the first open shows them at once", async () => {
    render(
      <RepCategoryList
        profile={profile}
        categories={categories}
        direction="received"
        visibleCount={5}
        hasNextPage={false}
        isFetchingNextPage={false}
        onShowMore={jest.fn()}
        onOpenGlobalCategory={jest.fn()}
      />
    );
    const tag = screen.getByRole("button", { name: "Curation" });
    // Signed out, nothing fetches them early.
    expect(mockDetailsLoaded).toBe(false);

    fireEvent.pointerEnter(tag.parentElement!);
    await waitFor(() => expect(mockDetailsLoaded).toBe(true));
    await act(async () => {});

    fireEvent.click(tag);
    // In the same render as the click. The joined panel stays hidden here:
    // jsdom has no layout to measure its row.
    expect(screen.getByText("details of Curation")).toBeInTheDocument();
    expect(loading()).toBeNull();
  });
});
