import { act, render, screen } from "@testing-library/react";
import { useCallback } from "react";
import PhoneListLayoutProvider from "@/components/mobile-navigation/PhoneListLayoutProvider";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: true, isAndroid: false, isIos: true }),
}));

const observed = new Map<Element, ResizeObserverCallback>();
let headerHeight = 0;

beforeEach(() => {
  observed.clear();
  globalThis.ResizeObserver = class {
    readonly #callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback;
    }
    observe(element: Element) {
      observed.set(element, this.#callback);
    }
    unobserve(element: Element) {
      observed.delete(element);
    }
    disconnect() {
      for (const [element, callback] of observed)
        if (callback === this.#callback) observed.delete(element);
    }
  } as unknown as typeof ResizeObserver;
});

function ListHeader() {
  const { registerRef, spaces } = useLayout();
  const setHeader = useCallback(
    (node: HTMLDivElement | null) => {
      if (node)
        node.getBoundingClientRect = () => new DOMRect(0, 0, 400, headerHeight);
      registerRef("header", node);
    },
    [registerRef]
  );
  return (
    <>
      <div ref={setHeader} data-testid="list-header" />
      <output data-testid="header-space">{spaces.headerSpace}</output>
    </>
  );
}

it("keeps a hidden list's header height current when the header changes size", () => {
  // The header first shows its 70px loading placeholder, then the real
  // header with the iPhone safe area on top.
  headerHeight = 70;
  render(
    <PhoneListLayoutProvider active={false}>
      <ListHeader />
    </PhoneListLayoutProvider>
  );
  expect(screen.getByTestId("header-space")).toHaveTextContent("70");

  headerHeight = 123;
  const header = screen.getByTestId("list-header");
  act(() => observed.get(header)?.([], {} as ResizeObserver));

  expect(screen.getByTestId("header-space")).toHaveTextContent("123");
});
