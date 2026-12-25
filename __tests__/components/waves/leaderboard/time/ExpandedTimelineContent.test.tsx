import React from "react";
import { render, act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";

let divProps: any = {};
let timelineProps: any = {};

jest.mock("framer-motion", () => ({
  __esModule: true,
  motion: {
    div: (props: any) => {
      divProps = props;
      return <div>{props.children}</div>;
    },
  },
}));

jest.mock("@/components/waves/leaderboard/time/HorizontalTimeline", () => ({
  HorizontalTimeline: (props: any) => {
    timelineProps = props;
    return <div data-testid="timeline" />;
  },
}));

import { ExpandedTimelineContent } from "@/components/waves/leaderboard/time/ExpandedTimelineContent";

describe("ExpandedTimelineContent", () => {
  beforeEach(() => {
    divProps = {};
    timelineProps = {};
  });

  it("exports component", () => {
    expect(typeof ExpandedTimelineContent).toBe("function");
  });

  it("localizes paging controls with and without remaining result counts", async () => {
    const user = userEvent.setup();
    const onLoadMorePast = jest.fn();
    const onLoadMoreFuture = jest.fn();
    const props = {
      decisions: [],
      nextDecisionTime: null,
      hasMorePast: true,
      hasMoreFuture: true,
      onLoadMorePast,
      onLoadMoreFuture,
    };
    const { rerender } = render(
      <RouteLanguageContext.Provider value="de-DE">
        <ExpandedTimelineContent
          {...props}
          remainingPastCount={12345}
          remainingFutureCount={null}
        />
      </RouteLanguageContext.Provider>
    );
    await user.click(
      screen.getByRole("button", { name: "Frühere anzeigen (12.345)" })
    );
    expect(onLoadMorePast).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Spätere anzeigen" }));
    expect(onLoadMoreFuture).toHaveBeenCalledTimes(1);

    rerender(
      <RouteLanguageContext.Provider value="en-US">
        <ExpandedTimelineContent
          {...props}
          remainingPastCount={0}
          remainingFutureCount={5}
        />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByRole("button", { name: "Show earlier" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Show 5 later" })).toBeVisible();
  });

  it("passes props to HorizontalTimeline and toggles animationComplete", () => {
    const decisions = [{ id: "1" }] as any;
    render(
      <ExpandedTimelineContent decisions={decisions} nextDecisionTime={5} />
    );

    // initial state from first render
    expect(timelineProps.decisions).toBe(decisions);
    expect(timelineProps.nextDecisionTime).toBe(5);
    expect(timelineProps.animationComplete).toBe(false);

    act(() => {
      divProps.onAnimationComplete();
    });

    expect(timelineProps.animationComplete).toBe(true);
  });
});
