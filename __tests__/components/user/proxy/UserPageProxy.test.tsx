import { AuthContext } from "@/components/auth/Auth";
import UserPageProxy, {
  ProxyMode,
} from "@/components/user/proxy/UserPageProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("@/components/user/proxy/list/ProxyList", () => (props: any) => (
  <div data-testid="list">
    <button onClick={() => props.onModeChange(ProxyMode.CREATE)}>create</button>
    <span data-testid="isself">{String(props.isSelf)}</span>
    <span data-testid="granted">
      {JSON.stringify(
        props.grantedProfileProxies.map((proxy: any) => [
          proxy.id,
          proxy.actions.map((action: any) => action.action_type),
        ])
      )}
    </span>
  </div>
));

jest.mock("@/components/user/proxy/create/ProxyCreate", () => (props: any) => (
  <div data-testid="create">
    <button onClick={() => props.onModeChange(ProxyMode.LIST)}>list</button>
  </div>
));

const ALICE = { id: "1", handle: "alice", query: "alice" };
const mockIdentity: { profile: Record<string, unknown> } = { profile: ALICE };
jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: () => mockIdentity,
}));

jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useIdentityEditingPaused: jest.fn(() => false),
}));

jest.mock("@tanstack/react-query", () => ({
  keepPreviousData: undefined,
  useQuery: jest.fn(() => ({ data: [], isFetching: false })),
}));

const auth = { connectedProfile: { id: "1" }, activeProfileProxy: null } as any;
const paused = useIdentityEditingPaused as jest.Mock;

const action = (id: string, action_type: ApiProfileProxyActionType) => ({
  id,
  action_type,
  revoked_at: null,
});
const proxy = (id: string, actions: unknown[]) => ({
  id,
  created_by: { id: "1" },
  granted_to: { id: "2" },
  actions,
});
const MIXED = proxy("mixed", [
  action("a", ApiProfileProxyActionType.AllocateRep),
  action("b", ApiProfileProxyActionType.CreateDropToWave),
  action("c", ApiProfileProxyActionType.AllocateCic),
  action("d", ApiProfileProxyActionType.ReadWave),
]);
const RATINGS_ONLY = proxy("ratings-only", [
  action("e", ApiProfileProxyActionType.AllocateRep),
  action("f", ApiProfileProxyActionType.AllocateCic),
]);

const answer = (data: unknown[] | undefined, isFetching = false) =>
  (useQuery as jest.Mock).mockReturnValue({ data, isFetching });

const renderOlder = ({ hideWhenEmpty = true } = {}) =>
  render(
    <AuthContext.Provider value={auth}>
      <UserPageProxy
        profile={mockIdentity.profile as any}
        hideWhenEmpty={hideWhenEmpty}
      />
    </AuthContext.Provider>
  );

const granted = () =>
  JSON.parse(screen.getByTestId("granted").textContent ?? "");

describe("UserPageProxy", () => {
  beforeEach(() => {
    paused.mockReturnValue(false);
    answer([]);
    mockIdentity.profile = ALICE;
  });

  it("switches modes under the Older proxies heading", () => {
    renderOlder();
    expect(
      screen.getByRole("heading", { name: "Older proxies" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("isself").textContent).toBe("true");
    fireEvent.click(screen.getByText("create"));
    expect(screen.getByTestId("create")).toBeInTheDocument();
    fireEvent.click(screen.getByText("list"));
    expect(screen.getByTestId("list")).toBeInTheDocument();
  });

  it("from the freeze, lists only the actions proxy TDH doesn't replace, and drops a proxy left with none", () => {
    paused.mockReturnValue(true);
    answer([MIXED, RATINGS_ONLY]);
    renderOlder();
    expect(granted()).toEqual([
      [
        "mixed",
        [
          ApiProfileProxyActionType.CreateDropToWave,
          ApiProfileProxyActionType.ReadWave,
        ],
      ],
    ]);
  });

  it("says what an older proxy lets an identity do, without naming waves only", () => {
    answer([MIXED]);
    renderOlder();
    expect(
      screen.getByText(
        "Proxies made on 6529.io before proxy TDH. Each lets one identity take the actions it lists for another. You can still accept, reject or revoke them."
      )
    ).toBeInTheDocument();
  });

  it("before the freeze, keeps REP and NIC actions, which Assign Proxy still makes", () => {
    answer([MIXED, RATINGS_ONLY]);
    renderOlder();
    expect(granted().map(([id]: [string]) => id)).toEqual([
      "mixed",
      "ratings-only",
    ]);
  });

  it("from the freeze, hides the section once it has read none, where proxy TDH shows above it", () => {
    paused.mockReturnValue(true);
    answer([RATINGS_ONLY]);
    const { container } = renderOlder({ hideWhenEmpty: true });
    expect(container).toBeEmptyDOMElement();
  });

  it("from the freeze, says there are no proxies where no proxy TDH shows, so the tab isn't blank", () => {
    paused.mockReturnValue(true);
    answer([RATINGS_ONLY]);
    renderOlder({ hideWhenEmpty: false });
    expect(
      screen.getByRole("heading", { name: "Older proxies" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("older-proxies-none")).toHaveTextContent(
      "No proxies."
    );
    expect(screen.queryByTestId("list")).toBeNull();
  });

  it.each([true, false])(
    "from the freeze, counts an identity with no handle as none read (proxy TDH above: %s)",
    (hideWhenEmpty) => {
      paused.mockReturnValue(true);
      mockIdentity.profile = { id: "1", handle: null, query: "0xa1" };
      answer(undefined);
      const { container } = renderOlder({ hideWhenEmpty });
      if (hideWhenEmpty) {
        expect(container).toBeEmptyDOMElement();
      } else {
        expect(screen.getByTestId("older-proxies-none")).toBeInTheDocument();
      }
    }
  );

  it("keeps the section while it reads", () => {
    paused.mockReturnValue(true);
    answer(undefined, true);
    renderOlder();
    expect(screen.getByTestId("older-proxies")).toBeInTheDocument();
  });

  it.each([true, false])(
    "before the freeze, keeps an empty section, so Assign Proxy stays (proxy TDH above: %s)",
    (hideWhenEmpty) => {
      answer([]);
      renderOlder({ hideWhenEmpty });
      expect(screen.getByTestId("list")).toBeInTheDocument();
      expect(screen.queryByTestId("older-proxies-none")).toBeNull();
    }
  );
});
