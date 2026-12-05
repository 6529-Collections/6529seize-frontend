import { renderHook } from "@testing-library/react";
import { useWaveMoveForWrites } from "@/hooks/useWaveMoveForWrites";
import { useWavesMovePhase } from "@/hooks/useWavesMovePhase";

const mockUseWaveById = jest.fn();

jest.mock("@/hooks/useWaveById", () => ({
  useWaveById: (...args: unknown[]) => mockUseWaveById(...args),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesMovePhase: jest.fn(() => "moved"),
}));

const WAVE = "w1";
const unsaid = { id: WAVE };
const decision = (staysOnSite: boolean) => ({
  id: "d1",
  wave_id: WAVE,
  stays_on_site: staysOnSite,
});

const run = (sources: readonly unknown[]) =>
  renderHook(() => useWaveMoveForWrites(WAVE, sources)).result.current;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useWavesMovePhase).mockReturnValue("moved");
  mockUseWaveById.mockReturnValue({ wave: undefined, isError: false });
});

describe("useWaveMoveForWrites", () => {
  it("takes the first source that says, and reads nothing", () => {
    const said = decision(false);
    expect(run([unsaid, said])).toEqual({ source: said, writeCheck: "known" });
    expect(mockUseWaveById).toHaveBeenCalledWith(WAVE, { enabled: false });
  });

  it("reads nothing before the freeze, when nothing is held for the move", () => {
    jest.mocked(useWavesMovePhase).mockReturnValue("none");
    expect(run([unsaid, null])).toEqual({ source: null, writeCheck: "known" });
    expect(mockUseWaveById).toHaveBeenCalledWith(WAVE, { enabled: false });
  });

  it("reads the wave from the freeze when no source says, and waits for it", () => {
    jest.mocked(useWavesMovePhase).mockReturnValue("frozen");
    expect(run([unsaid, null])).toEqual({
      source: null,
      writeCheck: "checking",
    });
    expect(mockUseWaveById).toHaveBeenCalledWith(WAVE, { enabled: true });
  });

  it("follows the wave's own answer once it is read", () => {
    const read = { id: WAVE, stays_on_site: false };
    mockUseWaveById.mockReturnValue({ wave: read, isError: false });
    expect(run([unsaid])).toEqual({ source: read, writeCheck: "known" });
  });

  it("is unavailable when the wave can't be read", () => {
    mockUseWaveById.mockReturnValue({ wave: undefined, isError: true });
    expect(run([unsaid])).toEqual({ source: null, writeCheck: "unavailable" });
  });

  it("is unavailable when the wave is read but doesn't say", () => {
    mockUseWaveById.mockReturnValue({ wave: { id: WAVE }, isError: false });
    expect(run([unsaid])).toEqual({ source: null, writeCheck: "unavailable" });
  });

  it("keeps waiting while the only answer kept is another wave's", () => {
    mockUseWaveById.mockReturnValue({
      wave: { id: "w2", stays_on_site: true },
      isError: false,
    });
    expect(run([unsaid])).toEqual({ source: null, writeCheck: "checking" });
  });
});
