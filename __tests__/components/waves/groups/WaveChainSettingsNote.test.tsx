import { render, screen } from "@testing-library/react";
import { AuthContext } from "@/components/auth/Auth";
import WaveChainSettingsNote from "@/components/waves/groups/WaveChainSettingsNote";
import { createMockAuthContext } from "@/__tests__/utils/testContexts";
import { createMockApiWave } from "@/__tests__/utils/mockFactories";
import type { ApiWave } from "@/generated/models/ApiWave";

const chainSettings: {
  onChain: boolean;
  manager: "loading" | "yes" | "no" | "unknown" | "none";
} = { onChain: true, manager: "loading" };
jest.mock("@/components/waves/specs/useWaveChainSettings", () => ({
  useWaveChainSettings: () => ({
    ...chainSettings,
    canSign: chainSettings.manager === "yes",
    save: jest.fn(),
  }),
}));

const renderNote = (wave: ApiWave) =>
  render(
    <AuthContext.Provider value={createMockAuthContext()}>
      <WaveChainSettingsNote wave={wave} />
    </AuthContext.Provider>
  );

const otherAuthor = { id: "other", handle: "other" } as ApiWave["author"];
const waveFor = (admin: boolean) =>
  createMockApiWave({
    author: otherAuthor,
    wave: { authenticated_user_eligible_for_admin: admin } as ApiWave["wave"],
  });
const adminWave = () => waveFor(true);

describe("WaveChainSettingsNote", () => {
  it("distinguishes manager access and chat changes from controller-only admin changes", () => {
    chainSettings.manager = "yes";
    renderNote(waveFor(false));
    expect(
      screen.getByText(
        "Managers can change the access and chat groups. Only the wave controller can change the admin group. Changing a group requires a wallet signature and a Network fee."
      )
    ).toBeInTheDocument();
  });

  it("tells a 6529.io admin the chain doesn't let sign who can", () => {
    chainSettings.manager = "no";
    renderNote(adminWave());
    expect(
      screen.getByText(/this wave's managers can change its settings/)
    ).toBeInTheDocument();
  });

  it("says nothing while the chain's answer is read, or to other viewers", () => {
    chainSettings.manager = "loading";
    const { container, unmount } = renderNote(adminWave());
    expect(container).toBeEmptyDOMElement();
    unmount();
    chainSettings.manager = "no";
    const other = renderNote(waveFor(false));
    expect(other.container).toBeEmptyDOMElement();
  });

  it("says nothing outside a moved wave", () => {
    chainSettings.onChain = false;
    chainSettings.manager = "yes";
    const { container } = renderNote(adminWave());
    expect(container).toBeEmptyDOMElement();
    chainSettings.onChain = true;
  });
});
