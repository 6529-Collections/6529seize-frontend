import { render, fireEvent } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import GroupCard from "@/components/groups/page/list/card/GroupCard";
import { AuthContext } from "@/components/auth/Auth";
import { useRouter } from "next/navigation";

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

jest.mock("@/components/groups/page/list/card/GroupCardContent", () => () => (
  <div>TDH 100</div>
));
jest.mock("@/components/groups/page/list/card/GroupCardCreator", () => () => (
  <div>Created by h</div>
));

const push = jest.fn();
(useRouter as jest.Mock).mockReturnValue({ push });

beforeEach(() => {
  push.mockClear();
});

describe("GroupCard", () => {
  const group: any = {
    id: "g1",
    name: "g",
    created_by: { handle: "h" },
    group: {
      tdh: {},
      rep: {},
      cic: {},
      level: {},
      owns_nfts: [],
      identity_group_id: null,
      identity_group_identities_count: 0,
      excluded_identity_group_id: null,
      excluded_identity_group_identities_count: 0,
    },
    created_at: 0,
    visible: true,
    is_private: false,
  };

  function renderComp(opts: any = {}) {
    return render(
      <AuthContext.Provider
        value={{ connectedProfile: { handle: "me" } } as any}
      >
        <GroupCard group={group} {...opts} />
      </AuthContext.Provider>
    );
  }

  it("exposes one Network link with the group details as its description", () => {
    const { getByRole } = renderComp();
    const link = getByRole("link", { name: "Network" });
    expect(link).toHaveAttribute("href", `/network?page=1&group=${group.id}`);
    expect(link).toHaveAccessibleDescription("TDH 100 Created by h");
  });

  it("renders the saved group card when the creator overview is missing", () => {
    const { getByRole } = renderComp({ group: { ...group, created_by: null } });

    expect(getByRole("link", { name: "Network" })).toHaveAttribute(
      "href",
      `/network?page=1&group=${group.id}`
    );
  });

  it("navigates to community view when pressing Enter", async () => {
    const user = userEvent.setup();
    const { getByRole } = renderComp();
    const cardLink = getByRole("link", { name: "Network" });

    cardLink.focus();
    await user.keyboard("{Enter}");

    expect(push).toHaveBeenCalledWith(`/network?page=1&group=${group.id}`);
  });

  it("navigates to community view when pressing Space", async () => {
    const user = userEvent.setup();
    const { getByRole } = renderComp();
    const cardLink = getByRole("link", { name: "Network" });

    cardLink.focus();
    await user.keyboard(" ");

    expect(push).toHaveBeenCalledWith(`/network?page=1&group=${group.id}`);
  });

  it("does not activate whole-card navigation for placeholders", () => {
    const { getByText, queryByRole } = render(
      <AuthContext.Provider value={{ connectedProfile: null } as any}>
        <GroupCard />
      </AuthContext.Provider>
    );

    fireEvent.click(getByText("Network"));

    expect(push).not.toHaveBeenCalled();
    expect(queryByRole("link")).not.toBeInTheDocument();
  });
  it("uses only plain banner colours in the card gradient", () => {
    const renderMarkup = (banner1: string) =>
      renderToStaticMarkup(
        <AuthContext.Provider value={{ connectedProfile: null } as any}>
          <GroupCard
            group={{
              ...group,
              created_by: {
                handle: "h",
                banner1_color: banner1,
                banner2_color: "#445566",
              },
            }}
          />
        </AuthContext.Provider>
      );

    expect(renderMarkup("#112233")).toContain(
      "linear-gradient(135deg, #112233 0%, #445566 100%)"
    );
    const withExtraDeclarations = renderMarkup(
      "#112233;position:fixed;inset:0"
    );
    expect(withExtraDeclarations).not.toContain("position:fixed");
    expect(withExtraDeclarations).not.toContain("#112233");
    expect(withExtraDeclarations).toContain("#445566 100%)");
  });
});
