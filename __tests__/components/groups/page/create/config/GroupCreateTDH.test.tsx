// @ts-nocheck
import { fireEvent, render } from "@testing-library/react";
import React from "react";
import GroupCreateTDH from "@/components/groups/page/create/config/GroupCreateTDH";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";

jest.mock(
  "@/components/groups/page/create/config/common/GroupCreateNumericValue",
  () => ({
    __esModule: true,
    default: (props: any) => {
      mockProps = props;
      return <div data-testid="numeric" />;
    },
  })
);

let mockProps: any = null;

describe("GroupCreateTDH", () => {
  it("passes value and setValue to GroupCreateNumericValue", () => {
    const setTDH = jest.fn();
    const tdh = {
      min: 3,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    } as any;
    const { getByTestId } = render(
      <GroupCreateTDH tdh={tdh} setTDH={setTDH} />
    );
    expect(getByTestId("numeric")).toBeInTheDocument();
    expect(mockProps.value).toBe(3);
    expect(mockProps.label).toBe("TDH at least");
    mockProps.setValue(7);
    expect(setTDH).toHaveBeenCalledWith({ ...tdh, min: 7 });
  });
});

describe("GroupCreateTDH for a group on the 6529 Network", () => {
  const { NetworkGroupContext } = jest.requireActual(
    "@/components/groups/assignment/networkGroupContext"
  );

  it("offers no xTDH choice, and a limit set there counts TDH alone", () => {
    const setTDH = jest.fn();
    const tdh = {
      min: null,
      max: null,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Both,
    } as any;
    const { container, queryByText } = render(
      <NetworkGroupContext.Provider value={true}>
        <GroupCreateTDH tdh={tdh} setTDH={setTDH} />
      </NetworkGroupContext.Provider>
    );
    expect(container.querySelector("[data-group-criteria-tabs]")).toBeNull();
    expect(queryByText(/xTDH/)).toBeNull();
    expect(mockProps.label).toBe("TDH at least");
    mockProps.setValue(7);
    expect(setTDH).toHaveBeenCalledWith({
      min: 7,
      max: null,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    });
  });

  it("says a loaded TDH + xTDH limit counts TDH alone there, and counts TDH alone only when asked", () => {
    const setTDH = jest.fn();
    const tdh = {
      min: 1000,
      max: null,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Both,
    } as any;
    const { getByRole, getByText } = render(
      <NetworkGroupContext.Provider value={true}>
        <GroupCreateTDH tdh={tdh} setTDH={setTDH} />
      </NetworkGroupContext.Provider>
    );
    expect(getByText("Count TDH alone")).toBeInTheDocument();
    expect(
      getByText("Confirm the TDH limit before saving.")
    ).toBeInTheDocument();
    expect(getByText(/1,000 ≤ TDH/)).toBeInTheDocument();
    expect(setTDH).not.toHaveBeenCalled();
    fireEvent.click(getByRole("button", { name: "Count TDH alone" }));
    expect(setTDH).toHaveBeenCalledWith({
      min: 1000,
      max: null,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    });
  });

  it("requires explicit conversion before editing an xTDH-only limit", () => {
    const setTDH = jest.fn();
    const { getByRole, getByText, queryByTestId } = render(
      <GroupCreateTDH
        tdh={{
          min: 5,
          max: 50,
          inclusion_strategy: ApiGroupTdhInclusionStrategy.Xtdh,
        }}
        setTDH={setTDH}
      />
    );
    expect(queryByTestId("numeric")).toBeNull();
    expect(getByText("5 ≤ TDH ≤ 50")).toHaveAttribute("dir", "ltr");
    expect(setTDH).not.toHaveBeenCalled();
    fireEvent.click(getByRole("button", { name: "Count TDH alone" }));
    expect(setTDH).toHaveBeenCalledWith({
      min: 5,
      max: 50,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    });
  });

  it("says nothing more for a limit that counts TDH, or no limit", () => {
    for (const tdh of [
      { min: 1000, max: null, inclusion_strategy: "TDH" },
      { min: null, max: null, inclusion_strategy: "BOTH" },
    ]) {
      const { queryByRole, unmount } = render(
        <NetworkGroupContext.Provider value={true}>
          <GroupCreateTDH tdh={tdh as any} setTDH={jest.fn()} />
        </NetworkGroupContext.Provider>
      );
      expect(queryByRole("button", { name: "Count TDH alone" })).toBeNull();
      unmount();
    }
  });
});
