import CreateWaveOutcomesRowManual from "@/components/waves/create-wave/outcomes/winners/rows/manual/CreateWaveOutcomesRowManual";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import {
  CreateWaveOutcomeType,
  type CreateWaveOutcomeConfig,
} from "@/types/waves.types";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

jest.mock("react-tooltip", () => ({
  Tooltip: ({ id, children }: { id: string; children: ReactNode }) => (
    <div id={id} role="tooltip">
      {children}
    </div>
  ),
}));

const outcome: CreateWaveOutcomeConfig = {
  type: CreateWaveOutcomeType.MANUAL,
  title: "Winner",
  credit: null,
  category: null,
  winnersConfig: null,
};

describe("CreateWaveOutcomesRowManual", () => {
  it.each([ApiWaveType.Approve, ApiWaveType.Rank])(
    "shows the %s outcome and removes only the selected row",
    async (waveType) => {
      const user = userEvent.setup();
      const removeFirst = jest.fn();
      const removeSecond = jest.fn();
      render(
        <>
          <CreateWaveOutcomesRowManual
            waveType={waveType}
            outcome={outcome}
            removeOutcome={removeFirst}
          />
          <CreateWaveOutcomesRowManual
            waveType={waveType}
            outcome={{ ...outcome, title: "Runner up" }}
            removeOutcome={removeSecond}
          />
        </>
      );

      expect(screen.getAllByRole("heading", { name: "Manual" })).toHaveLength(
        2
      );
      expect(screen.queryByText(/Max winners/i)).not.toBeInTheDocument();
      const ids = ["Winner", "Runner up"].map((title) => {
        const id = screen.getByRole("tooltip", { name: title }).id;
        expect(id).toBeTruthy();
        expect(screen.getByText(title, { selector: "p" })).toHaveAttribute(
          "data-tooltip-id",
          id
        );
        return id;
      });
      expect(new Set(ids).size).toBe(2);

      expect(
        screen.getByRole("button", { name: "Remove Winner" })
      ).toBeEnabled();
      await user.click(
        screen.getByRole("button", { name: "Remove Runner up" })
      );
      expect(removeFirst).not.toHaveBeenCalled();
      expect(removeSecond).toHaveBeenCalledTimes(1);
    }
  );

  it.each([null, "   "])(
    "keeps the Remove label when the title is %j",
    (title) => {
      render(
        <CreateWaveOutcomesRowManual
          waveType={ApiWaveType.Rank}
          outcome={{ ...outcome, title }}
          removeOutcome={jest.fn()}
        />
      );
      expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled();
    }
  );

  it("leaves chat empty", () => {
    const { container } = render(
      <CreateWaveOutcomesRowManual
        waveType={ApiWaveType.Chat}
        outcome={outcome}
        removeOutcome={jest.fn()}
      />
    );
    expect(container.firstChild).toBeEmptyDOMElement();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
