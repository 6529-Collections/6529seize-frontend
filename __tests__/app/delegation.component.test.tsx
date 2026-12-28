import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";
import { useSetTitle } from "@/contexts/TitleContext";
import DelegationPage from "@/app/delegation/[...section]/page.client";
import { AuthContext } from "@/components/auth/Auth";
import { DelegationCenterSection } from "@/types/enums";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock(
  "@/components/delegation/DelegationCenterMenu",
  () => (props: any) => (
    <>
      <button
        data-testid="menu"
        onClick={() => props.setActiveSection(DelegationCenterSection.CHECKER)}
      >
        Menu
      </button>
      <button
        data-testid="delegation-center-menu"
        onClick={() => props.setActiveSection(DelegationCenterSection.CENTER)}
      >
        Delegation Center
      </button>
      <span data-testid="address-query">{props.address_query}</span>
      <button onClick={() => props.setAddressQuery("")}>Clear wallet</button>
      <button
        onClick={() =>
          props.setAddressQuery("0x0000000000000000000000000000000000000529")
        }
      >
        Check another wallet
      </button>
    </>
  )
);

const push = jest.fn();
const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));

window.scrollTo = jest.fn();

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({
    title: "Test Title",
    setTitle: jest.fn(),
    notificationCount: 0,
    setNotificationCount: jest.fn(),
    setWaveData: jest.fn(),
  }),
  useSetTitle: jest.fn(),
  useSetNotificationCount: jest.fn(),
  useSetWaveData: jest.fn(),
  TitleProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("Delegation page component", () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
  });

  it("localizes the hub title while preserving the wallet checker's own title", async () => {
    await loadLocaleMessages("es-ES");
    const page = (section: DelegationCenterSection) => (
      <RouteLanguageContext.Provider value="es-ES">
        <DelegationPage
          section={section}
          addressQuery=""
          collectionQuery=""
          useCaseQuery={0}
        />
      </RouteLanguageContext.Provider>
    );
    const { rerender } = render(page(DelegationCenterSection.CENTER));
    expect(useSetTitle).toHaveBeenLastCalledWith(
      "Coleccionar con seguridad | 6529.io"
    );
    rerender(page(DelegationCenterSection.CHECKER));
    expect(useSetTitle).toHaveBeenLastCalledWith("Wallet Checker | 6529.io");
  });

  it("calls router push when active section changes", () => {
    render(
      <AuthContext.Provider value={{ setTitle: jest.fn() } as any}>
        <DelegationPage
          section={DelegationCenterSection.CENTER}
          addressQuery=""
          collectionQuery=""
          useCaseQuery={0}
        />
      </AuthContext.Provider>
    );
    fireEvent.click(screen.getByTestId("menu"));
    expect(push).toHaveBeenCalledWith(
      `/safe-collecting/${DelegationCenterSection.CHECKER}`
    );
  });

  it("does not clear a wallet checker query while navigating away", () => {
    const address = "0x6feea4b5ee60ad140a0d7b0df2d7903ae865456e";
    render(
      <AuthContext.Provider value={{ setTitle: jest.fn() } as any}>
        <DelegationPage
          section={DelegationCenterSection.CHECKER}
          addressQuery={address}
          collectionQuery=""
          useCaseQuery={0}
        />
      </AuthContext.Provider>
    );
    expect(replace).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("delegation-center-menu"));

    expect(push).toHaveBeenCalledWith("/safe-collecting");
    expect(replace).not.toHaveBeenCalled();
  });

  it("restores wallet checker state from URL props after browser history navigation", () => {
    const address = "0x6feea4b5ee60ad140a0d7b0df2d7903ae865456e";
    const { rerender } = render(
      <AuthContext.Provider value={{ setTitle: jest.fn() } as any}>
        <DelegationPage
          section={DelegationCenterSection.CHECKER}
          addressQuery={address}
          collectionQuery=""
          useCaseQuery={0}
        />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("address-query")).toHaveTextContent(address);
    expect(replace).not.toHaveBeenCalled();

    rerender(
      <AuthContext.Provider value={{ setTitle: jest.fn() } as any}>
        <DelegationPage
          section={DelegationCenterSection.CENTER}
          addressQuery=""
          collectionQuery=""
          useCaseQuery={0}
        />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("address-query")).toHaveTextContent("");
    replace.mockClear();

    rerender(
      <AuthContext.Provider value={{ setTitle: jest.fn() } as any}>
        <DelegationPage
          section={DelegationCenterSection.CHECKER}
          addressQuery={address}
          collectionQuery=""
          useCaseQuery={0}
        />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("address-query")).toHaveTextContent(address);
    expect(replace).not.toHaveBeenCalled();
  });

  it("preserves forwarded queries and section anchors on the Safe Collecting hub", () => {
    window.history.replaceState(
      {},
      "",
      "/safe-collecting?utm_source=old-link#safe-setup"
    );
    render(
      <DelegationPage
        section={DelegationCenterSection.CENTER}
        addressQuery=""
        collectionQuery=""
        useCaseQuery={0}
      />
    );
    expect(replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?utm_source=old-link");
    expect(window.location.hash).toBe("#safe-setup");
    window.history.replaceState({}, "", "/");
  });

  it.each(["", "name.eth", "0x0000000000000000000000000000000000000529"])(
    "does not replay server metadata on wallet checker mount: %s",
    (address) => {
      render(
        <React.StrictMode>
          <DelegationPage
            section={DelegationCenterSection.CHECKER}
            addressQuery={address}
            collectionQuery=""
            useCaseQuery={0}
          />
        </React.StrictMode>
      );
      expect(replace).not.toHaveBeenCalled();
    }
  );

  it("navigates for wallet edits but does not replay updated server props", () => {
    const props = {
      section: DelegationCenterSection.CHECKER,
      addressQuery: "0x6feea4b5ee60ad140a0d7b0df2d7903ae865456e",
      collectionQuery: "",
      useCaseQuery: 0,
    };
    const { rerender } = render(<DelegationPage {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear wallet" }));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenLastCalledWith(
      "/safe-collecting/wallet-checker",
      {
        scroll: false,
      }
    );

    rerender(<DelegationPage {...props} addressQuery="" />);
    expect(replace).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Check another wallet" })
    );
    const nextAddress = "0x0000000000000000000000000000000000000529";
    expect(replace).toHaveBeenCalledTimes(2);
    expect(replace).toHaveBeenLastCalledWith(
      `/safe-collecting/wallet-checker?address=${nextAddress}`,
      { scroll: false }
    );

    rerender(<DelegationPage {...props} addressQuery={nextAddress} />);
    expect(replace).toHaveBeenCalledTimes(2);
  });
});
