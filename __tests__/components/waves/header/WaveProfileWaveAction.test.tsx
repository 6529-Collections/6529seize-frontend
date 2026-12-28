import { act, render, screen } from "@testing-library/react";
import WaveProfileWaveAction from "@/components/waves/header/options/profile-wave/WaveProfileWaveAction";
import type { ApiWave } from "@/generated/models/ApiWave";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";

const wave = { id: "wave", author: { id: "owner" } } as ApiWave;
let mockSelected: string | null = null;
let mockPending = false;
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: { id: "owner", profile_wave_id: mockSelected },
  }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWaveCreationOnChain: () => false,
}));
jest.mock("@/hooks/useProfileWaveMutation", () => ({
  useProfileWaveMutation: () => ({ isPending: mockPending }),
}));

describe("WaveProfileWaveAction", () => {
  it.each([
    {
      selected: false,
      idle: "waves.streamControls.profileWave.set",
      pending: "waves.streamControls.profileWave.saving",
    },
    {
      selected: true,
      idle: "waves.streamControls.profileWave.clear",
      pending: "waves.streamControls.profileWave.clearing",
    },
  ] as const)(
    "updates the action and busy label when selected is $selected",
    ({ selected, idle, pending }) => {
      mockSelected = selected ? wave.id : null;
      mockPending = false;
      const view = render(<WaveProfileWaveAction wave={wave} />);
      try {
        expect(
          screen.getByRole("menuitem", { name: t("en-US", idle) })
        ).toBeEnabled();
        act(() => saveLanguagePreference("fr-FR"));
        expect(
          screen.getByRole("menuitem", { name: t("fr-FR", idle) })
        ).toBeEnabled();
        mockPending = true;
        view.rerender(<WaveProfileWaveAction wave={wave} isMobile />);
        expect(
          screen.getByRole("button", { name: t("fr-FR", pending), busy: true })
        ).toBeDisabled();
      } finally {
        view.unmount();
        saveLanguagePreference(null);
      }
    }
  );
});
