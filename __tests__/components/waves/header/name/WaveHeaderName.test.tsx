jest.mock("@/hooks/waves/useWaveConfiguration", () => ({
  useWaveConfiguration: (wave: unknown) => wave,
}));
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import WaveHeaderName from "@/components/waves/header/name/WaveHeaderName";
import { AuthContext } from "@/components/auth/Auth";
import { createMockAuthContext } from "@/__tests__/utils/testContexts";
import { createMockApiWave } from "@/__tests__/utils/mockFactories";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  WaveInformationPanelContext,
  WAVE_NAME_EDIT_VIEW,
} from "@/components/brain/mobile/WaveInformationPanelContext";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

jest.mock(
  "@/components/waves/header/name/WaveHeaderNameEditModal",
  () => () => null
);

// Outside a wave that moved to the 6529 Network unless a test says so.
const chainSettings = { onChain: false, canSign: false };
/** The `ask` each render passed: whether the 6529 Network was asked. */
const asked: (boolean | undefined)[] = [];
jest.mock("@/components/waves/specs/useWaveChainSettings", () => ({
  useWaveChainSettings: (
    _wave: unknown,
    options?: { readonly ask?: boolean }
  ) => {
    asked.push(options?.ask);
    return { ...chainSettings, manager: "none", save: jest.fn() };
  },
}));

jest.mock("@/helpers/waves/waves.helpers", () => ({
  ...jest.requireActual("@/helpers/waves/waves.helpers"),
  canEditWave: jest.fn(),
}));

const { canEditWave } = require("@/helpers/waves/waves.helpers");

describe("WaveHeaderName", () => {
  const wave = createMockApiWave({
    id: "w1",
    name: "Wave",
    author: { handle: "bob" } as ApiWave["author"],
    chat: {
      scope: { group: { is_direct_message: false } },
    } as ApiWave["chat"],
  });

  afterEach(() => {
    chainSettings.onChain = false;
    chainSettings.canSign = false;
    asked.length = 0;
  });

  it.each([true, false])(
    "asks the 6529 Network only for someone 6529.io lists as an admin (%s)",
    (listedAdmin) => {
      (canEditWave as jest.Mock).mockReturnValue(listedAdmin);
      render(<WaveHeaderName wave={wave} />);
      expect(asked.length).toBeGreaterThan(0);
      expect(asked.every((ask) => ask === listedAdmin)).toBe(true);
    }
  );

  it.each([true, false])(
    "in a moved wave, offers the rename only when the 6529 Network lets sign (%s)",
    (canSign) => {
      chainSettings.onChain = true;
      chainSettings.canSign = canSign;
      // 6529.io lists them as an admin; the network decides.
      (canEditWave as jest.Mock).mockReturnValue(true);
      render(<WaveHeaderName wave={wave} />);
      expect(
        screen.queryByRole("button", { name: "Edit wave name" }) !== null
      ).toBe(canSign);
    }
  );

  it("offers no rename in a moved wave while acting as a proxy", () => {
    chainSettings.onChain = true;
    chainSettings.canSign = true;
    (canEditWave as jest.Mock).mockReturnValue(true);
    render(
      <AuthContext.Provider
        value={createMockAuthContext({
          activeProfileProxy: { id: "proxy-1" } as never,
        })}
      >
        <WaveHeaderName wave={wave} />
      </AuthContext.Provider>
    );
    expect(screen.queryByRole("button", { name: "Edit wave name" })).toBeNull();
  });

  it("uses the desktop name as a rename trigger when user can edit", () => {
    (canEditWave as jest.Mock).mockReturnValue(true);
    render(<WaveHeaderName wave={wave} />);
    expect(
      screen.getByRole("button", { name: "Edit wave name" })
    ).toBeVisible();
    const name = screen.getByRole("button", { name: "Wave" });
    expect(name).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(name);
    expect(name).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("link", { name: "Wave" })).toBeNull();
  });

  it.each(["inline", "overlay"])(
    "shows a static desktop heading in the %s sidebar when user cannot edit",
    (layout) => {
      (canEditWave as jest.Mock).mockReturnValue(false);
      const name = <WaveHeaderName wave={wave} />;
      render(
        layout === "overlay" ? (
          <WaveInformationPanelContext.Provider
            value={{
              plainReadOnlyName: true,
              view: "about",
              contentId: "editor",
              container: null,
              open: jest.fn(),
              back: jest.fn(),
            }}
          >
            {name}
          </WaveInformationPanelContext.Provider>
        ) : (
          name
        )
      );
      expect(
        screen.queryByRole("button", { name: "Edit wave name" })
      ).toBeNull();
      expect(screen.queryByRole("link", { name: "Wave" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Wave" })).toBeNull();
      expect(
        screen.getByRole("heading", { name: "Wave" }).className
      ).not.toContain("group-hover");
    }
  );

  it.each([true, false])(
    "uses the name to rename inside About only when edit eligible (%s)",
    (eligible) => {
      (canEditWave as jest.Mock).mockReturnValue(eligible);
      const open = jest.fn();
      render(
        <WaveInformationPanelContext.Provider
          value={{
            view: "about",
            contentId: "editor",
            container: null,
            open,
            back: jest.fn(),
          }}
        >
          <WaveHeaderName wave={wave} />
        </WaveInformationPanelContext.Provider>
      );
      if (eligible) {
        const name = screen.getByRole("button", { name: "Wave" });
        expect(name).toHaveAttribute("aria-controls", "editor");
        fireEvent.click(name);
        expect(open).toHaveBeenCalledWith(WAVE_NAME_EDIT_VIEW, "Rename wave");
        expect(screen.queryByRole("link", { name: "Wave" })).toBeNull();
      } else {
        expect(screen.queryByRole("button", { name: "Wave" })).toBeNull();
        expect(screen.getByRole("link", { name: "Wave" })).toHaveAttribute(
          "href",
          "/waves/w1"
        );
        expect(open).not.toHaveBeenCalled();
      }
    }
  );

  it("hides edit button for DM waves even when user can edit", () => {
    (canEditWave as jest.Mock).mockReturnValue(true);
    render(
      <WaveHeaderName
        wave={{
          ...wave,
          chat: {
            scope: { group: { is_direct_message: true, is_hidden: false } },
          } as ApiWave["chat"],
        }}
      />
    );
    expect(screen.queryByRole("button", { name: "Edit wave name" })).toBeNull();
  });

  it("shows subwave context with parent link", () => {
    (canEditWave as jest.Mock).mockReturnValue(false);
    render(
      <WaveHeaderName
        wave={{
          ...wave,
          name: "Child Wave",
          parent_wave: {
            id: "parent-wave",
            name: "Parent Wave",
          } as NonNullable<ApiWave["parent_wave"]>,
        }}
      />
    );

    const hierarchy = screen.getByRole("navigation", {
      name: "Wave hierarchy",
    });
    expect(hierarchy).toBeInTheDocument();
    expect(hierarchy).toHaveTextContent(/Subwave of\s*Parent Wave/);
    expect(screen.getByText("Subwave of")).toBeInTheDocument();
    const parentLink = screen.getByRole("link", {
      name: "Open parent wave: Parent Wave",
    });
    expect(parentLink).toHaveAttribute(
      "title",
      "Open parent wave: Parent Wave"
    );
    expect(parentLink).toHaveAttribute("href", "/waves/parent-wave");
    expect(screen.getAllByText("Child Wave")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Child Wave" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Child Wave" })).toBeNull();
  });

  it("hides subwave hierarchy for root waves", () => {
    (canEditWave as jest.Mock).mockReturnValue(false);
    render(<WaveHeaderName wave={wave} />);

    expect(
      screen.queryByRole("navigation", { name: "Wave hierarchy" })
    ).toBeNull();
    expect(screen.queryByText("Subwave of")).toBeNull();
    expect(screen.queryByText("Parent Wave")).toBeNull();
  });
});
