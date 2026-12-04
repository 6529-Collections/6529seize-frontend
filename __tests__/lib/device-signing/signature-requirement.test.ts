import {
  DEVICE_SIGNATURE_REQUIREMENT_TTL_MS,
  forgetDeviceSignatureRequirement,
  isDeviceSignatureRequiredNow,
  noteDeviceSignatureRequired,
} from "@/lib/device-signing/signature-requirement";

const NOW = Date.UTC(2026, 11, 1, 12, 0);

/** The module as a reloaded page sees it. */
const reloaded =
  (): typeof import("@/lib/device-signing/signature-requirement") => {
    let module!: typeof import("@/lib/device-signing/signature-requirement");
    jest.isolateModules(() => {
      module = jest.requireActual("@/lib/device-signing/signature-requirement");
    });
    return module;
  };

describe("signature requirement", () => {
  beforeEach(() => {
    localStorage.clear();
    forgetDeviceSignatureRequirement();
  });

  it("holds for a while after 6529.io's refusal, then lapses", () => {
    expect(isDeviceSignatureRequiredNow(NOW)).toBe(false);

    noteDeviceSignatureRequired(NOW);

    expect(isDeviceSignatureRequiredNow(NOW + 60_000)).toBe(true);
    expect(
      isDeviceSignatureRequiredNow(NOW + DEVICE_SIGNATURE_REQUIREMENT_TTL_MS)
    ).toBe(false);
  });

  it("lets a refusal stored in the future lapse, as after the clock moved back", () => {
    noteDeviceSignatureRequired(NOW + 10 * 60_000);

    expect(isDeviceSignatureRequiredNow(NOW)).toBe(false);
    // A refusal within the minute ahead still counts (minute-clock rounding).
    noteDeviceSignatureRequired(NOW + 30_000);
    expect(isDeviceSignatureRequiredNow(NOW)).toBe(true);
  });

  it("keeps the last refusal across a reload, with the same limit", () => {
    noteDeviceSignatureRequired(NOW);

    const page = reloaded();

    expect(page.isDeviceSignatureRequiredNow(NOW + 60_000)).toBe(true);
    expect(
      page.isDeviceSignatureRequiredNow(
        NOW + DEVICE_SIGNATURE_REQUIREMENT_TTL_MS
      )
    ).toBe(false);
  });

  it("holds for this page when storage fails", () => {
    const setItem = jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });

    noteDeviceSignatureRequired(NOW);

    expect(isDeviceSignatureRequiredNow(NOW + 60_000)).toBe(true);
    expect(reloaded().isDeviceSignatureRequiredNow(NOW + 60_000)).toBe(false);
    setItem.mockRestore();
  });
});
