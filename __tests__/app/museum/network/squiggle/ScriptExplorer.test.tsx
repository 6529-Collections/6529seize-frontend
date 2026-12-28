import { act, fireEvent, render, screen } from "@testing-library/react";
import { ScriptExplorer } from "@/app/museum/network/series/_squiggle/steps/ScriptExplorer";
import { MUSEUM_HASH_FALLBACK } from "@/app/museum/network/series/_squiggle/steps/stepModel";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";

jest.mock("@/app/museum/network/series/_squiggle/steps/ExplorerCanvas", () => ({
  ExplorerCanvas: () => null,
}));

jest.mock("@/app/museum/network/series/_squiggle/steps/scriptSource", () => ({
  readScriptLines: async () => null,
}));

afterEach(() => {
  act(() => saveLanguagePreference(null));
  jest.restoreAllMocks();
});

it("announces a step in the selected language and keeps byte edits quiet", async () => {
  await loadLocaleMessages("de-DE");
  saveLanguagePreference("en-US");
  jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No index"));
  const museum = { id: 6529, hash: MUSEUM_HASH_FALLBACK };
  const { container } = render(
    <ScriptExplorer museum={museum} initial={museum} pending={null} />
  );
  const live = container.querySelector(
    'p[aria-live="polite"][aria-atomic="true"]'
  );
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(live).toHaveTextContent("#6529, step 2 of 8 Parameters");
  act(() => saveLanguagePreference("de-DE"));
  expect(live).toHaveTextContent("#6529, Schritt 2 von 8 Parameter");
  expect(live).toHaveTextContent("Vor dem Zeichnen wandelt das Skript");
  const beforeEdit = live?.textContent;
  fireEvent.click(
    screen.getByRole("button", { name: "Byte 26 um eins erhöhen" })
  );
  await screen.findByText("Geändert von #6529, Schritt 2 von 8");
  expect(live?.textContent).toBe(beforeEdit);
});
