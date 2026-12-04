import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import WaveDropDeleteButton from "@/components/utils/button/WaveDropDeleteButton";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";

let mockOpacityProps: any;
let mockChainEntries: object | null = null;

jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  useChainEntryWriters: () => mockChainEntries,
}));

jest.mock("@/components/utils/animation/CommonAnimationWrapper", () => ({
  __esModule: true,
  default: ({ children }: any) => <div data-testid="wrapper">{children}</div>,
}));

jest.mock("@/components/utils/animation/CommonAnimationOpacity", () => ({
  __esModule: true,
  default: (props: any) => {
    mockOpacityProps = props;
    return <div data-testid="opacity">{props.children}</div>;
  },
}));

jest.mock(
  "@/components/drops/view/item/options/delete/DropsListItemDeleteDropModal",
  () => ({
    __esModule: true,
    default: ({ onDropDeleted }: any) => (
      <div data-testid="modal">
        <button data-testid="confirm" onClick={() => onDropDeleted()} />
      </div>
    ),
  })
);

describe("WaveDropDeleteButton", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockChainEntries = null;
  });
  afterEach(() => jest.useRealTimers());

  it("says Withdraw Entry for an entry withdrawn on the 6529 Network", () => {
    mockChainEntries = { withdrawEntry: jest.fn() };
    render(
      <WaveDropDeleteButton
        drop={{ id: "1", drop_type: ApiDropType.Participatory } as any}
      />
    );
    expect(
      screen.getByRole("button", { name: "Withdraw Entry" })
    ).toBeInTheDocument();
  });

  it("says Withdraw Entry for an entry the API still types as chat", () => {
    mockChainEntries = { withdrawEntry: jest.fn() };
    render(
      <WaveDropDeleteButton
        drop={
          {
            id: "1",
            drop_type: ApiDropType.Chat,
            competition_entry: { competition_id: "c1", entry_id: "e1" },
          } as any
        }
      />
    );
    expect(
      screen.getByRole("button", { name: "Withdraw Entry" })
    ).toBeInTheDocument();
  });

  it.each(["checking", "unavailable"] as const)(
    "keeps Delete Drop while the page's wave check is %s",
    (writeCheck) => {
      mockChainEntries = { withdrawEntry: jest.fn() };
      render(
        <WavesMoveScope wave={{ id: "w1" }} waveId="w1" writeCheck={writeCheck}>
          <WaveDropDeleteButton
            drop={{ id: "1", drop_type: ApiDropType.Participatory } as any}
          />
        </WavesMoveScope>
      );
      expect(
        screen.getByRole("button", { name: "Delete Drop" })
      ).toBeInTheDocument();
    }
  );

  it("keeps Delete Drop for a chat post, which 6529.io still deletes", () => {
    mockChainEntries = { withdrawEntry: jest.fn() };
    render(
      <WaveDropDeleteButton
        drop={{ id: "1", drop_type: ApiDropType.Chat } as any}
      />
    );
    expect(
      screen.getByRole("button", { name: "Delete Drop" })
    ).toBeInTheDocument();
  });

  it("opens modal and navigates back after deletion", () => {
    const back = jest.spyOn(window.history, "back").mockImplementation();
    render(<WaveDropDeleteButton drop={{ id: "1" } as any} />);
    const trigger = screen.getByRole("button", { name: "Delete Drop" });
    expect(trigger).toHaveClass("tw-h-10", "tw-border-red/20", "tw-bg-red/5");
    fireEvent.click(trigger);
    expect(screen.getByTestId("modal")).toBeInTheDocument();
    expect(mockOpacityProps.elementRole).toBeUndefined();
    fireEvent.click(screen.getByTestId("confirm"));
    jest.advanceTimersByTime(300);
    expect(back).toHaveBeenCalled();
    back.mockRestore();
  });
});
