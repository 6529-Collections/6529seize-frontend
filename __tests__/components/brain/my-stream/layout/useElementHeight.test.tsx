import { render } from "@testing-library/react";
import { useElementHeight } from "@/components/brain/my-stream/layout/useElementHeight";

type Observer = {
  readonly callback: () => void;
  readonly observe: jest.Mock;
  readonly disconnect: jest.Mock;
};

const observers: Observer[] = [];
const OriginalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  observers.length = 0;
  globalThis.ResizeObserver = class {
    readonly observe = jest.fn();
    readonly disconnect = jest.fn();
    readonly unobserve = jest.fn();
    constructor(readonly callback: () => void) {
      observers.push(this);
    }
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  globalThis.ResizeObserver = OriginalResizeObserver;
});

let shown = 0;
function Probe({ attached }: { readonly attached: boolean }) {
  const [ref, height] = useElementHeight();
  shown = height;
  return attached ? <div ref={ref} data-testid="measured" /> : null;
}

function withOffsetHeight(px: () => number, run: () => void) {
  const original = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetHeight"
  );
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get: px,
  });
  try {
    run();
  } finally {
    if (original) {
      Object.defineProperty(HTMLElement.prototype, "offsetHeight", original);
    }
  }
}

describe("useElementHeight", () => {
  it("is 0 while nothing is attached", () => {
    render(<Probe attached={false} />);
    expect(shown).toBe(0);
    expect(observers).toHaveLength(0);
  });

  it("reads the element when it attaches and follows its resizes before the next paint", () => {
    let px = 138;
    withOffsetHeight(
      () => px,
      () => {
        const { getByTestId } = render(<Probe attached />);
        expect(shown).toBe(138);
        expect(observers).toHaveLength(1);
        expect(observers[0]!.observe).toHaveBeenCalledWith(
          getByTestId("measured")
        );
        // Outside act: only a synchronous commit shows the new height here.
        const environment = globalThis as unknown as {
          IS_REACT_ACT_ENVIRONMENT?: boolean | undefined;
        };
        const previous = environment.IS_REACT_ACT_ENVIRONMENT;
        environment.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          px = 0;
          observers[0]!.callback();
          expect(shown).toBe(0);
        } finally {
          environment.IS_REACT_ACT_ENVIRONMENT = previous;
        }
      }
    );
  });

  it("stops observing and goes back to 0 when the element goes away", () => {
    withOffsetHeight(
      () => 138,
      () => {
        const { rerender } = render(<Probe attached />);
        expect(shown).toBe(138);
        rerender(<Probe attached={false} />);
        expect(observers[0]!.disconnect).toHaveBeenCalled();
        expect(shown).toBe(0);
      }
    );
  });
});
