/** @jest-environment node */

import { renderToString } from "react-dom/server";

type LineProps = { readonly options: { readonly animation?: false } };

const lineMock = jest.fn((props: LineProps) => (
  <canvas data-animation={String(props.options.animation)} />
));

jest.mock("react-chartjs-2", () => ({
  Line: (props: LineProps) => lineMock(props),
}));

const ProgressChart: typeof import("@/components/levels/ProgressChart").default =
  require("@/components/levels/ProgressChart").default;

describe("ProgressChart on the server", () => {
  it("renders without a window and leaves the animation setting to the browser", () => {
    expect(typeof window).toBe("undefined");

    const html = renderToString(<ProgressChart />);

    expect(html).toContain("<canvas");
    expect(lineMock).toHaveBeenCalledTimes(1);
    expect(lineMock.mock.calls[0]?.[0].options.animation).toBeUndefined();
  });
});
