import { AuthContext } from "@/components/auth/Auth";
import UserPageProxy, {
  ProxyMode,
} from "@/components/user/proxy/UserPageProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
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

jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: () => ({
    profile: { id: "1", handle: "alice", query: "alice" },
  }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn(() => ({ data: [], isFetching: false })),
}));

const auth = { connectedProfile: { id: "1" }, activeProfileProxy: null } as any;

describe("UserPageProxy", () => {
  it("switches modes", () => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageProxy profile={{ id: "1", handle: "alice" } as any} />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("isself").textContent).toBe("true");
    fireEvent.click(screen.getByText("create"));
    expect(screen.getByTestId("create")).toBeInTheDocument();
    fireEvent.click(screen.getByText("list"));
    expect(screen.getByTestId("list")).toBeInTheDocument();
  });

  it("lists only the actions proxy TDH doesn't replace, and drops a proxy left with none", () => {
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
    (useQuery as jest.Mock).mockReturnValueOnce({
      data: [
        proxy("mixed", [
          action("a", ApiProfileProxyActionType.AllocateRep),
          action("b", ApiProfileProxyActionType.CreateDropToWave),
          action("c", ApiProfileProxyActionType.AllocateCic),
          action("d", ApiProfileProxyActionType.ReadWave),
        ]),
        proxy("ratings-only", [
          action("e", ApiProfileProxyActionType.AllocateRep),
          action("f", ApiProfileProxyActionType.AllocateCic),
        ]),
      ],
      isFetching: false,
    });
    render(
      <AuthContext.Provider value={auth}>
        <UserPageProxy profile={{ id: "1", handle: "alice" } as any} />
      </AuthContext.Provider>
    );
    expect(JSON.parse(screen.getByTestId("granted").textContent ?? "")).toEqual(
      [
        [
          "mixed",
          [
            ApiProfileProxyActionType.CreateDropToWave,
            ApiProfileProxyActionType.ReadWave,
          ],
        ],
      ]
    );
  });
});
