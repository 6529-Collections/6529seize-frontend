import { render, screen } from "@testing-library/react";
import type { ContextType } from "react";
import ViewsBelowNotice from "@/components/brain/my-stream/layout/ViewsBelowNotice";
import {
  LayoutContext,
  useLayout,
} from "@/components/brain/my-stream/layout/LayoutContext";

const VIEW = "calc(100dvh - 60px)";
const outer = {
  waveViewStyle: { height: VIEW, maxHeight: VIEW },
} as unknown as ContextType<typeof LayoutContext>;

let seen: ContextType<typeof LayoutContext> | null = null;
function View() {
  seen = useLayout();
  return <p>{String(seen.waveViewStyle.height)}</p>;
}

function renderBelow(height: number) {
  return render(
    <LayoutContext.Provider value={outer}>
      <ViewsBelowNotice height={height}>
        <View />
      </ViewsBelowNotice>
    </LayoutContext.Provider>
  );
}

describe("ViewsBelowNotice", () => {
  it("shortens the views inside it by the notice's height", () => {
    renderBelow(138);
    expect(screen.getByText(`calc(${VIEW} - 138px)`)).toBeInTheDocument();
  });

  it("passes the layout through unchanged when there is no notice", () => {
    renderBelow(0);
    expect(seen).toBe(outer);
  });
});
