import { render } from "@testing-library/react";
import React from "react";

const directMessagesListMock = jest.fn();
const mockEnabled = jest.fn();
jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: () => mockEnabled() }));
jest.mock("@/components/e2ee/list/E2eeConversationListPage", () => ({
  E2eeConversationListPage: ({ native }: { readonly native: boolean }) =>
    native && <div data-testid="native-inbox" />,
}));

jest.mock("@/components/brain/direct-messages/DirectMessagesList", () => ({
  __esModule: true,
  default: (props: any) => {
    directMessagesListMock(props);
    return <div data-testid="direct-messages" />;
  },
}));

const useLayoutMock = jest.fn();
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => useLayoutMock(),
}));

import BrainMobileMessages from "@/components/brain/mobile/BrainMobileMessages";

describe("BrainMobileMessages", () => {
  beforeEach(() => {
    directMessagesListMock.mockClear();
    mockEnabled.mockReturnValue(false);
    useLayoutMock.mockReturnValue({ mobileWavesViewStyle: { height: "42px" } });
  });

  it("shows just the shared inbox in the app when encryption is enabled", () => {
    mockEnabled.mockReturnValue(true);
    const { getByTestId } = render(<BrainMobileMessages />);
    expect(getByTestId("native-inbox")).toBeVisible();
    expect(directMessagesListMock).not.toHaveBeenCalled();
  });

  it("renders and passes scrollContainerRef to DirectMessagesList", () => {
    const { container } = render(<BrainMobileMessages />);

    expect(directMessagesListMock).toHaveBeenCalledTimes(1);
    const { scrollContainerRef } = directMessagesListMock.mock.calls[0][0];
    const rootDiv = container.firstChild as HTMLElement;

    // ref should point to the rendered div
    expect(scrollContainerRef.current).toBe(rootDiv);
    // style from useLayout should be applied
    expect(rootDiv).toHaveAttribute("style", "height: 42px;");
    expect(rootDiv).toHaveClass(
      "tw-pb-[calc(4rem+env(safe-area-inset-bottom,0px))]"
    );
  });
});
