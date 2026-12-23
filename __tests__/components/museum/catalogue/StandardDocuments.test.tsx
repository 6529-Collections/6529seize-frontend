import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StandardDocuments } from "@/components/museum/catalogue/standards/StandardDocuments";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";

jest.mock("@/lib/museum/catalogue/standardsExport", () => ({
  exportStandard: async () => ({
    kind: "iiif",
    text: '{"label":"Original title"}',
    fileName: "work.json",
    mediaType: "application/ld+json",
    summary: { kind: "iiif", images: 1, fields: 1 },
  }),
}));

afterEach(() => {
  act(() => saveLanguagePreference(null));
  jest.restoreAllMocks();
});

async function openRecord() {
  await loadLocaleMessages("de-DE");
  saveLanguagePreference("en-US");
  const user = userEvent.setup();
  render(
    <StandardDocuments
      items={[
        {
          kind: "iiif",
          summary: { kind: "iiif", images: 1, fields: 1 },
          manifest: null,
        },
      ]}
      input={{
        subjectId: "0x01",
        localId: "work",
        subjectKind: "work",
        registry: "eip155:1:0x01",
        href: "/museum/network/works/work",
        records: [],
        imageSizes: [],
        iiifSubjects: [],
      }}
      origin="https://example.org"
    />
  );
  await user.click(
    screen.getByRole("button", { name: "Show the IIIF manifest" })
  );
  return screen.findByRole("status");
}

it("relabels clipboard feedback while preserving the original document", async () => {
  const status = await openRecord();
  fireEvent.click(
    screen.getByRole("button", { name: "Copy the IIIF manifest" })
  );
  await screen.findByText("The IIIF manifest is on the clipboard.");
  act(() => saveLanguagePreference("de-DE"));
  expect(status).toHaveTextContent(
    "Das IIIF-Manifest befindet sich in der Zwischenablage."
  );
  expect(await navigator.clipboard.readText()).toBe(
    '{"label":"Original title"}'
  );
  expect(screen.getByRole("region")).toHaveTextContent(
    '{"label":"Original title"}'
  );
});

it("relabels a failed copy without retrying it", async () => {
  const status = await openRecord();
  const write = jest
    .spyOn(navigator.clipboard, "writeText")
    .mockRejectedValue(new Error("Denied"));
  fireEvent.click(
    screen.getByRole("button", { name: "Copy the IIIF manifest" })
  );
  await screen.findByText("The IIIF manifest could not be copied.");
  act(() => saveLanguagePreference("de-DE"));
  expect(status).toHaveTextContent(
    "IIIF-Manifest konnte nicht kopiert werden."
  );
  expect(write).toHaveBeenCalledTimes(1);
});

it("relabels download feedback while retaining the original file name", async () => {
  const status = await openRecord();
  const click = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => undefined);
  fireEvent.click(
    screen.getByRole("button", {
      name: "Download the IIIF manifest as work.json",
    })
  );
  expect(status).toHaveTextContent("Downloading work.json.");
  act(() => saveLanguagePreference("de-DE"));
  expect(status).toHaveTextContent("work.json wird heruntergeladen.");
  expect(click).toHaveBeenCalledTimes(1);
});
