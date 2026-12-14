import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";

import { DoFieldNote } from "@/components/transactions/do/DoInputs";
import {
  DoFileInput,
  DoFlagsInput,
} from "@/components/transactions/do/DoKindInputs";
import type { MessageKey } from "@/i18n/messages";
import { u8 } from "@/lib/chain/codec/schema";
import type { DoPickItem } from "@/lib/chain-transactions/do/entry";
import type { Typed } from "@/lib/chain-transactions/do/fieldValues";
import {
  fileOf,
  flagsOf,
  type FileHow,
  type FlagsHow,
} from "@/lib/chain-transactions/do/kinds";

/**
 * The flags and file inputs of a /transactions/do form
 * (components/transactions/do/DoKindInputs.tsx): a tick for each bit, and
 * a file read in the page, never uploaded, whose items are picked as a
 * pick's are. Made-up data: these wallets hold nothing on any chain.
 */

const MISTAKE = { problem: { words: "transactions.doScreen.cantFill" } };

const FLAGS: FlagsHow = {
  kind: "flags",
  bits: [
    { value: 1, words: "transactions.where.coming" },
    { value: 2, words: "transactions.where.validatorApp" },
    { value: 8, words: "transactions.where.onPages" },
  ],
};

function Flags({
  how = FLAGS,
  width = 8,
  start = null,
  busy = false,
  onTyped,
}: {
  readonly how?: FlagsHow;
  /** How many bits the field holds: a u8's 8, unless a test says. */
  readonly width?: number;
  readonly start?: Typed;
  readonly busy?: boolean;
  readonly onTyped: (typed: Typed) => void;
}) {
  const [typed, setTyped] = useState<Typed>(start);
  return (
    <>
      <span id="flags-label">Where it shows</span>
      <DoFlagsInput
        locale="en-US"
        id="flags"
        busy={busy}
        describedBy="flags-below"
        typed={typed}
        onChange={(next) => {
          setTyped(next);
          onTyped(next);
        }}
        how={how}
        width={width}
        labelledBy="flags-label"
        row="noHelp"
        path="scope.flags"
      />
    </>
  );
}

const tick = (name: string) =>
  fireEvent.click(screen.getByRole("checkbox", { name }));

describe("a flags field's ticks", () => {
  it("show one tick a bit, in its words, and write the OR of those ticked", () => {
    const onTyped = jest.fn();
    render(<Flags onTyped={onTyped} />);
    expect(
      screen.getByRole("group", { name: "Where it shows" })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    tick("In the 6529 validator app");
    tick("On each identity's page");
    expect(onTyped).toHaveBeenLastCalledWith(["2", "8"]);
    expect(flagsOf(["2", "8"], FLAGS, u8)).toEqual({ value: 10 });
    tick("In the 6529 validator app");
    expect(onTyped).toHaveBeenLastCalledWith(["8"]);
    expect(
      screen.getByRole("checkbox", { name: "On each identity's page" })
    ).toBeChecked();
  });

  it("show none for bits that aren't each one bit once", () => {
    const twice: FlagsHow = {
      kind: "flags",
      bits: [
        { value: 4, words: "transactions.where.coming" },
        { value: 4, words: "transactions.where.onPages" },
      ],
    };
    render(<Flags how={twice} onTyped={jest.fn()} />);
    expect(screen.getByRole("group")).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("show none when a bit is too big for the field, which refuses", () => {
    const wide: FlagsHow = {
      kind: "flags",
      bits: [
        { value: 1, words: "transactions.where.coming" },
        { value: 256, words: "transactions.where.onPages" },
      ],
    };
    const { unmount } = render(<Flags how={wide} onTyped={jest.fn()} />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(flagsOf([], wide, u8)).toEqual(MISTAKE);
    unmount();
    // A field of 16 bits holds both.
    render(<Flags how={wide} width={16} onTyped={jest.fn()} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("keep a tick the form started from that isn't a bit, so the field still refuses", () => {
    const onTyped = jest.fn();
    render(<Flags start={["16"]} onTyped={onTyped} />);
    tick("Coming");
    expect(onTyped).toHaveBeenLastCalledWith(["16", "1"]);
    expect(flagsOf(["16", "1"], FLAGS, u8)).toEqual(MISTAKE);
  });

  it("can't be changed while the form is busy", () => {
    render(<Flags busy start={["1"]} onTyped={jest.fn()} />);
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).toBeDisabled();
    }
  });
});

const WALLET = /^0x[0-9a-f]{40}$/;
const NAMES = ["first", "second", "third"];
const ONE = `0x${"01".repeat(20)}`;
const TWO = `0x${"02".repeat(20)}`;
const THREE = `0x${"03".repeat(20)}`;

/** A file of wallets, one a line; null when a line isn't one. */
const readWallets = jest.fn((text: string): DoPickItem[] | null => {
  const lines = text.split("\n").filter((line) => line !== "");
  return lines.every((line) => WALLET.test(line))
    ? lines.map((line, i) => ({
        key: line,
        value: line,
        say: {
          words: "transactions.doScreen.signers.named",
          values: { handle: NAMES[i] ?? "more", wallet: line },
        },
      }))
    : null;
});

const ONE_OF: FileHow = { kind: "file", read: readWallets };

/** A file the page reads in the test, as a browser gives it its bytes. */
function fileOfBytes(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const file = new File([bytes], name);
  const arrayBuffer = jest.fn(() => Promise.resolve(bytes));
  Object.defineProperty(file, "arrayBuffer", { value: arrayBuffer });
  return { file, arrayBuffer };
}

const textFile = (text: string, name = "wallets.txt") =>
  fileOfBytes(new TextEncoder().encode(text), name);

/** A file whose bytes come only when the test calls `finish`. */
function slowFile(name: string) {
  const file = new File([""], name);
  let give: (bytes: Uint8Array) => void = () => undefined;
  Object.defineProperty(file, "arrayBuffer", {
    value: () =>
      new Promise<Uint8Array>((resolve) => {
        give = resolve;
      }),
  });
  return {
    file,
    finish: (text: string) => give(new TextEncoder().encode(text)),
  };
}

/** Lets reads that have finished hand on what they read. */
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/**
 * A file input with its field's words under it, as the form shows a
 * field's problem (fileOf's) under its input.
 */
function FileField({
  how = ONE_OF,
  start = null,
  busy = false,
  path = "who",
  top = true,
  onTyped,
}: {
  readonly how?: FileHow;
  readonly start?: Typed;
  readonly busy?: boolean;
  /** The field's place in the form ("rows[]" in a list's row). */
  readonly path?: string;
  /** Whether the field is at the body's top, with no struct or row above it. */
  readonly top?: boolean;
  readonly onTyped: (typed: Typed) => void;
}) {
  const [typed, setTyped] = useState<Typed>(start);
  const read = fileOf(typed, how, top);
  return (
    <>
      <label id="file-label" htmlFor="file">
        Wallets
      </label>
      <DoFileInput
        locale="en-US"
        id="file"
        busy={busy}
        describedBy="file-below"
        typed={typed}
        onChange={(next) => {
          setTyped(next);
          onTyped(next);
        }}
        how={how}
        labelledBy="file-label"
        slug="test-entry"
        path={path}
        top={top}
      />
      <div id="file-below">
        <DoFieldNote
          locale="en-US"
          problem={"problem" in read ? read.problem : null}
          waiting={false}
        />
      </div>
    </>
  );
}

/** The file input: the group of a file's items has the field's label too. */
const fileInput = () => screen.getByLabelText("Wallets", { selector: "input" });

const choose = (file: File) =>
  fireEvent.change(fileInput(), { target: { files: [file] } });

/** The last value the field held, read as the body reads it. */
const lastRead = (onTyped: jest.Mock, how: FileHow = ONE_OF) =>
  fileOf(onTyped.mock.lastCall?.[0] as Typed, how, true);

describe("a file field", () => {
  let fetchSpy: jest.SpyInstance;
  let openSpy: jest.SpyInstance;

  beforeEach(() => {
    readWallets.mockClear();
    fetchSpy = jest.spyOn(globalThis, "fetch");
    openSpy = jest.spyOn(XMLHttpRequest.prototype, "open");
  });

  afterEach(() => {
    // The file is read in the page: nothing of it goes over the network.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    openSpy.mockRestore();
  });

  it("offers a good file's items, and takes the one picked", async () => {
    const onTyped = jest.fn();
    render(<FileField onTyped={onTyped} />);
    choose(textFile(`${ONE}\n${TWO}\n`).file);
    const second = await screen.findByRole("radio", { name: /^second/ });
    expect(
      screen.getByRole("radiogroup", { name: "Wallets" })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByText("Chosen: wallets.txt")).toBeInTheDocument();
    expect(lastRead(onTyped)).toEqual({ empty: true });
    fireEvent.click(second);
    expect(lastRead(onTyped)).toEqual({ value: TWO });
  });

  it("offers several, listed in the order picked where the order matters", async () => {
    const ordered: FileHow = { ...ONE_OF, many: "ordered" };
    const onTyped = jest.fn();
    render(<FileField how={ordered} onTyped={onTyped} />);
    choose(textFile(`${ONE}\n${TWO}\n${THREE}\n`).file);
    fireEvent.click(await screen.findByRole("checkbox", { name: /third/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /first/ }));
    expect(lastRead(onTyped, ordered)).toEqual({ value: [THREE, ONE] });
  });

  it("offers several, listed in the file's order where it doesn't", async () => {
    const inFileOrder: FileHow = { ...ONE_OF, many: "any" };
    const onTyped = jest.fn();
    render(<FileField how={inFileOrder} onTyped={onTyped} />);
    choose(textFile(`${ONE}\n${TWO}\n${THREE}\n`).file);
    fireEvent.click(await screen.findByRole("checkbox", { name: /third/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /first/ }));
    expect(lastRead(onTyped, inFileOrder)).toEqual({ value: [ONE, THREE] });
  });

  it("shows a bad file's words and offers nothing, so nothing from it is signed", async () => {
    const onTyped = jest.fn();
    render(<FileField onTyped={onTyped} />);
    choose(textFile(`${ONE}\nnot a wallet\n`).file);
    expect(
      await screen.findByText(
        "This page can't read this file, so nothing was picked from it."
      )
    ).toBeInTheDocument();
    expect(readWallets).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(lastRead(onTyped)).toEqual({
      problem: { words: "transactions.doFile.unread" },
    });
  });

  it("says so when a file has nothing in it to choose", async () => {
    const onTyped = jest.fn();
    render(<FileField onTyped={onTyped} />);
    choose(textFile("\n\n").file);
    expect(
      await screen.findByText(
        "This file has nothing in it to choose from. Choose another file."
      )
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(lastRead(onTyped)).toEqual({
      problem: { words: "transactions.doFile.empty" },
    });
  });

  it("refuses items the entry's own read got wrong, and names them in the console", async () => {
    // Each line's item sets another field, which an item of several can't.
    const several: FileHow = {
      kind: "file",
      many: "any",
      read: (text) =>
        readWallets(text)?.map((item) => ({ ...item, sets: { day: 1 } })) ??
        null,
    };
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    const onTyped = jest.fn();
    render(<FileField how={several} onTyped={onTyped} />);
    choose(textFile(`${ONE}\n${TWO}\n`).file);
    expect(
      await screen.findByText("This page can't fill in this change yet.")
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(lastRead(onTyped, several)).toEqual(MISTAKE);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith(
      `/transactions/do/test-entry: the items of the file field "who" can't be offered: ${ONE}: sets other fields in a pick of several; ${TWO}: sets other fields in a pick of several`
    );
    logged.mockRestore();
  });

  it("takes what a file's items found only at the body's top", async () => {
    const carrying: FileHow = {
      kind: "file",
      read: (text) =>
        readWallets(text)?.map((item) => ({ ...item, found: { line: 1 } })) ??
        null,
    };
    const onTop = jest.fn();
    const { unmount } = render(<FileField how={carrying} onTyped={onTop} />);
    choose(textFile(`${ONE}\n`).file);
    fireEvent.click(await screen.findByRole("radio", { name: /first/ }));
    expect(lastRead(onTop, carrying)).toEqual({
      value: ONE,
      found: { line: 1 },
    });
    unmount();

    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    const inRow = jest.fn();
    render(
      <FileField how={carrying} path="rows[]" top={false} onTyped={inRow} />
    );
    choose(textFile(`${ONE}\n`).file);
    expect(
      await screen.findByText("This page can't fill in this change yet.")
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(fileOf(inRow.mock.lastCall?.[0] as Typed, carrying, false)).toEqual(
      MISTAKE
    );
    expect(logged).toHaveBeenCalledWith(
      `/transactions/do/test-entry: the items of the file field "rows[]" can't be offered: ${ONE}: carries found where its field can't take it`
    );
    logged.mockRestore();
  });

  it("refuses a file that isn't UTF-8 text without reading its items", async () => {
    const onTyped = jest.fn();
    render(<FileField onTyped={onTyped} />);
    choose(fileOfBytes(new Uint8Array([0x30, 0x78, 0xff, 0xfe]), "a.bin").file);
    await waitFor(() => expect(onTyped).toHaveBeenCalled());
    expect(readWallets).not.toHaveBeenCalled();
    expect(lastRead(onTyped)).toEqual({
      problem: { words: "transactions.doFile.unread" },
    });
  });

  it("refuses a file over 1 MB before reading any of it", async () => {
    const onTyped = jest.fn();
    render(<FileField onTyped={onTyped} />);
    const big = fileOfBytes(new Uint8Array(1_048_576 + 1), "big.txt");
    choose(big.file);
    expect(
      await screen.findByText("This file is over 1 MB. Choose a smaller one.")
    ).toBeInTheDocument();
    expect(big.arrayBuffer).not.toHaveBeenCalled();
    expect(readWallets).not.toHaveBeenCalled();
    expect(lastRead(onTyped)).toEqual({
      problem: { words: "transactions.doFile.tooBig" },
    });
  });

  it("keeps the file chosen last, whichever read finishes first", async () => {
    const onTyped = jest.fn();
    render(<FileField onTyped={onTyped} />);
    const slow = slowFile("first.txt");
    choose(slow.file);
    choose(textFile(`${TWO}\n`, "second.txt").file);
    await screen.findByRole("radio", { name: new RegExp(TWO) });
    slow.finish(`${ONE}\n`);
    // The first file's read finishes after the second's, and is dropped.
    await waitFor(() => expect(readWallets).toHaveBeenCalledTimes(2));
    await settle();
    expect(onTyped).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Chosen: second.txt")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(TWO) }));
    expect(lastRead(onTyped)).toEqual({ value: TWO });
  });

  it("drops a read still going when the field's entry changes, or the field goes", async () => {
    const onTyped = jest.fn();
    const { rerender, unmount } = render(<FileField onTyped={onTyped} />);
    const before = slowFile("before.txt");
    choose(before.file);
    rerender(
      <FileField how={{ ...ONE_OF, many: "any" }} onTyped={onTyped} />
    );
    before.finish(`${ONE}\n`);
    await waitFor(() => expect(readWallets).toHaveBeenCalledTimes(1));
    await settle();
    expect(onTyped).not.toHaveBeenCalled();
    expect(screen.queryByText("Chosen: before.txt")).not.toBeInTheDocument();

    const gone = slowFile("gone.txt");
    choose(gone.file);
    unmount();
    gone.finish(`${ONE}\n`);
    await waitFor(() => expect(readWallets).toHaveBeenCalledTimes(2));
    await settle();
    expect(onTyped).not.toHaveBeenCalled();
  });

  it("tells the person their file stays in the browser, what of it is used, and how big it can be", () => {
    render(<FileField onTyped={jest.fn()} />);
    // The note under the field stays empty until there is a problem. The
    // test's description reader joins that empty part after the hint with a
    // space, which browsers trim.
    expect(fileInput()).toHaveAccessibleDescription(
      /^Your file is read in your browser and never uploaded\. Only what you pick from it goes into the change\. It can be up to 1 MB of text\.\s*$/
    );
  });

  it("clears its choice when clicked, so a file fixed and chosen again is read again", () => {
    render(<FileField onTyped={jest.fn()} />);
    const input = fileInput();
    const setValue = jest.fn();
    Object.defineProperty(input, "value", {
      configurable: true,
      get: () => "",
      set: setValue,
    });
    fireEvent.click(input);
    expect(setValue).toHaveBeenCalledWith("");
  });

  it("can't be changed while the form is busy", () => {
    const start: Typed = {
      name: "wallets.txt",
      picked: [],
      items: [
        {
          key: ONE,
          value: ONE,
          say: { words: "transactions.where.coming" as MessageKey },
        },
      ],
    };
    render(<FileField busy start={start} onTyped={jest.fn()} />);
    expect(fileInput()).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Coming" })).toBeDisabled();
  });
});
