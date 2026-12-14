import { render } from "@testing-library/react";
import ChainWaveIdRedirect from "@/components/waves/ChainWaveIdRedirect";
import { useWaveData } from "@/hooks/useWaveData";

const mockReplace = jest.fn();
let mockPathname = "";

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ replace: mockReplace }),
}));

jest.mock("@/hooks/useWaveData", () => ({
  useWaveData: jest.fn(),
}));

const CHAIN_ID =
  "0x003e385713024eded2c39c1e3876d18acf6a05de935ea5a44215d1b930b77955";
const WAVE_ID = "842962c6-1996-4e1e-816b-033c6b562205";

const loadWave = (wave: { id: string } | undefined) =>
  jest.mocked(useWaveData).mockReturnValue({ data: wave } as any);

describe("ChainWaveIdRedirect", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.history.replaceState(null, "", "/?tab=votes&drop=d1#entry");
  });

  it.each([
    [`/waves/${CHAIN_ID}`, `/waves/${WAVE_ID}`],
    [`/messages/${CHAIN_ID}`, `/messages/${WAVE_ID}`],
    [`/waves/${CHAIN_ID}/decisions`, `/waves/${WAVE_ID}/decisions`],
    [`/waves/${CHAIN_ID}/decisions/alpha`, `/waves/${WAVE_ID}/decisions/alpha`],
  ])("moves %s to %s with the query and hash", (pathname, destination) => {
    mockPathname = pathname;
    loadWave({ id: WAVE_ID });

    render(<ChainWaveIdRedirect chainId={CHAIN_ID} />);

    expect(useWaveData).toHaveBeenCalledWith({ waveId: CHAIN_ID });
    expect(mockReplace).toHaveBeenCalledWith(
      `${destination}?tab=votes&drop=d1#entry`
    );
  });

  it("waits while the wave loads", () => {
    mockPathname = `/waves/${CHAIN_ID}`;
    loadWave(undefined);

    render(<ChainWaveIdRedirect chainId={CHAIN_ID} />);

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays on a native wave, whose id is its chain id", () => {
    mockPathname = `/waves/${CHAIN_ID}`;
    loadWave({ id: CHAIN_ID });

    render(<ChainWaveIdRedirect chainId={CHAIN_ID} />);

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays when the path no longer holds the chain id", () => {
    mockPathname = `/waves/${WAVE_ID}`;
    loadWave({ id: WAVE_ID });

    render(<ChainWaveIdRedirect chainId={CHAIN_ID} />);

    expect(mockReplace).not.toHaveBeenCalled();
  });
});
