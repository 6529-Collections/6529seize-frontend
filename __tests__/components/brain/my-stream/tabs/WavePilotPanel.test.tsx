import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import WavePilotPanel from "@/components/brain/my-stream/tabs/WavePilotPanel";
import type {
  WavePilotRequest,
  WavePilotResponse,
} from "@/types/desktop-shell";

const fingerprint = "0x" + "12".repeat(32);
const initial: WavePilotResponse = {
  ok: true,
  phase: "new",
  pin: "ab".repeat(32),
  package: "",
  welcome: "",
  fingerprint: "",
  index: 0,
  count: 0,
  contacts: [],
  reachable: 0,
  messages: [],
};
const verify: WavePilotResponse = {
  ...initial,
  phase: "verify",
  fingerprint,
  count: 2,
};
const ready: WavePilotResponse = { ...verify, phase: "ready" };
const userScope = {
  waveId: "wave-1",
  address: "0x" + "1".repeat(40),
  onClose: jest.fn(),
};
const requestMock = () =>
  jest.fn<Promise<WavePilotResponse>, [WavePilotRequest]>();
const click = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("requires the founder to independently check the roster and full fingerprint", async () => {
  const request = requestMock()
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ ...verify, welcome: "aa" })
    .mockResolvedValueOnce(ready);
  render(<WavePilotPanel {...userScope} request={request} />);
  await click("Start as founder");
  change("Guest 1 package", "invalid");
  expect(screen.getByLabelText("Guest 1 package")).toHaveAccessibleDescription(
    /full hexadecimal package/
  );
  change("Guest 1 package", "aabb");
  change("Guest 2 package (optional)", "aabb");
  expect(
    screen.getByRole("button", { name: "Create conversation" })
  ).toBeDisabled();
  expect(
    screen.getByLabelText("Guest 2 package (optional)")
  ).toHaveAccessibleDescription(/different package/);
  change("Guest 2 package (optional)", "");
  await click("Create conversation");
  expect(request).toHaveBeenLastCalledWith({ op: "found", packages: ["aabb"] });
  expect(await screen.findByLabelText("Welcome code")).toHaveValue("aa");
  expect(screen.getByLabelText("Welcome code")).toHaveFocus();
  expect(
    screen.getByRole("button", { name: "Copy welcome code" })
  ).toBeEnabled();
  change("Your agreed role", "0");
  change("Agreed group size", "2");
  change(
    "Fingerprint received from another participant",
    fingerprint.slice(0, -1) + "1"
  );
  fireEvent.click(screen.getByLabelText("Every role and fingerprint matches."));
  await click("Confirm pairing");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "The details don’t match"
  );
  expect(screen.getByLabelText("Your agreed role")).toHaveAccessibleDescription(
    /details don’t match/
  );
  expect(request).toHaveBeenCalledTimes(2);
  change("Fingerprint received from another participant", fingerprint);
  change("Your agreed role", "1");
  await click("Confirm pairing");
  expect(request).toHaveBeenCalledTimes(2);
  change("Your agreed role", "0");
  await click("Confirm pairing");
  expect(request).toHaveBeenLastCalledWith({
    op: "confirm",
    fingerprint,
    index: 0,
    count: 2,
  });
  expect(await screen.findByLabelText("Test message")).toBeEnabled();
});

it("exchanges a guest package for a Welcome and waits for confirmation", async () => {
  const request = requestMock()
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ ...initial, phase: "joining", package: "aabb" })
    .mockResolvedValueOnce({ ...verify, index: 1 });
  render(<WavePilotPanel {...userScope} request={request} />);
  await click("Join as guest");
  expect(await screen.findByLabelText("Your package")).toHaveValue("aabb");
  expect(
    screen.getByRole("button", { name: "Copy your package" })
  ).toBeEnabled();
  change("Welcome code", "a");
  expect(screen.getByLabelText("Welcome code")).toHaveAccessibleDescription(
    /full hexadecimal welcome/
  );
  change("Welcome code", "aa00");
  await click("Open invitation");
  expect(request).toHaveBeenLastCalledWith({ op: "join", welcome: "aa00" });
  expect(await screen.findByLabelText("Chat fingerprint")).toHaveValue(
    fingerprint
  );
  expect(screen.queryByLabelText("Test message")).not.toBeInTheDocument();
});

it("keeps the draft on failure and renders only plain text after a queued retry", async () => {
  const text = "<img src='test'> https://example.org";
  const message = { text, sender: 0, copies: 0, pending: true };
  const request = requestMock()
    .mockResolvedValueOnce(ready)
    .mockRejectedValueOnce(new Error("private failure"))
    .mockResolvedValueOnce({ ...ready, ok: false })
    .mockResolvedValueOnce(ready)
    .mockResolvedValueOnce({ ...ready, messages: [message] })
    .mockResolvedValueOnce({
      ...ready,
      messages: [{ ...message, pending: false, copies: 1 }],
      reachable: 1,
    });
  render(<WavePilotPanel {...userScope} request={request} />);
  await screen.findByLabelText("Test message");
  change("Test message", "💬".repeat(513));
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  change("Test message", text);
  await click("Send");
  expect(await screen.findByRole("alert")).not.toHaveTextContent(
    "private failure"
  );
  expect(screen.getByLabelText("Test message")).toHaveValue(text);
  expect(screen.getByRole("alert")).toHaveTextContent(/check the chat history/);
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Refresh" })).toHaveFocus();
  await click("Refresh");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled()
  );
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  await click("Refresh");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled()
  );
  expect(screen.getByLabelText("Test message")).toHaveValue(text);
  expect(request).toHaveBeenLastCalledWith({ op: "status" });
  await click("Send");
  expect(request).toHaveBeenLastCalledWith({ op: "send", text });
  expect(await screen.findByText("Queued on this device")).toBeInTheDocument();
  expect(screen.getByLabelText("Test message")).toHaveValue("");
  expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Test message")).toHaveFocus();
  screen.getByRole("button", { name: "Sync now" }).focus();
  await click("Sync now");
  expect(request).toHaveBeenLastCalledWith({ op: "sync" });
  expect(
    await screen.findByText("Relays that accepted this message: 1")
  ).toBeInTheDocument();
});

it("blocks sending with unsaved relay contacts and saves only distinct cards", async () => {
  const card = "127.0.0.1:4321#" + "ab".repeat(32);
  const request = requestMock()
    .mockResolvedValueOnce(ready)
    .mockResolvedValueOnce({ ...ready, contacts: [card] })
    .mockResolvedValueOnce({ ...ready, contacts: [card], reachable: 1 });
  render(<WavePilotPanel {...userScope} request={request} />);
  fireEvent.click(await screen.findByText("Device and relay contacts"));
  change("Test message", "draft");
  change("Relay contact cards", card + "\n" + card);
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save contacts" })).toBeDisabled();
  expect(
    screen.getByLabelText("Relay contact cards")
  ).toHaveAccessibleDescription(/different address/);
  change("Relay contact cards", "8.8.8.8:443#1234");
  expect(screen.getByRole("button", { name: "Save contacts" })).toBeDisabled();
  expect(
    screen.getByLabelText("Relay contact cards")
  ).toHaveAccessibleDescription(/IPv4/);
  change("Relay contact cards", "192.0.2.1:443#1234");
  expect(screen.getByRole("button", { name: "Save contacts" })).toBeDisabled();
  change("Relay contact cards", "127.0.0.1:65536#1234");
  expect(
    screen.getByLabelText("Relay contact cards")
  ).toHaveAccessibleDescription(/IPv4/);
  change("Relay contact cards", card);
  await click("Save contacts");
  expect(request).toHaveBeenCalledWith({ op: "relays", contacts: [card] });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled()
  );
});

it.each([{ waveId: "wave-2" }, { address: "0x" + "2".repeat(40) }])(
  "drops stale state and late replies on scope change %p",
  async (next) => {
    let resolve!: (value: WavePilotResponse) => void;
    const request = requestMock()
      .mockResolvedValueOnce(ready)
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          })
      )
      .mockResolvedValueOnce(initial);
    const view = render(<WavePilotPanel {...userScope} request={request} />);
    await screen.findByLabelText("Test message");
    change("Test message", "private draft");
    await click("Sync now");
    view.rerender(
      <WavePilotPanel {...userScope} {...next} request={request} />
    );
    expect(screen.queryByDisplayValue("private draft")).not.toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () =>
      resolve({
        ...ready,
        messages: [
          { sender: 1, text: "stale reply", pending: false, copies: 0 },
        ],
      })
    );
    await screen.findByText("Join as guest");
    expect(screen.queryByText("stale reply")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Test message")).not.toBeInTheDocument();
  }
);

const connected: WavePilotResponse = {
  ...ready,
  contacts: ["127.0.0.1:1000#abcd"],
  reachable: 1,
};
const received = {
  ...connected,
  messages: [{ sender: 1, text: "hello", pending: false, copies: 0 }],
};
function deferredSync() {
  let finish!: (reply: WavePilotResponse) => void;
  const pending = new Promise<WavePilotResponse>((resolve) => {
    finish = resolve;
  });
  return { pending, finish };
}
it("leaves the draft focused and sends exactly once after the active poll", async () => {
  const { pending, finish } = deferredSync();
  const request = requestMock()
    .mockResolvedValueOnce(connected)
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(received);
  render(<WavePilotPanel {...userScope} request={request} />);
  const box = await screen.findByLabelText("Test message");
  box.focus();
  change("Test message", "still writing");
  fireEvent.focus(window);
  expect(box).toHaveFocus();
  expect(box).toBeEnabled();
  expect(request.mock.calls).toEqual([[{ op: "status" }], [{ op: "sync" }]]);
  await click("Send");
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => finish(received));
  expect(request.mock.calls.slice(2)).toEqual([
    [{ op: "send", text: "still writing" }],
  ]);
  expect(screen.getByText("hello")).toBeInTheDocument();
  expect(box).toHaveValue("");
  expect(box).toHaveFocus();
});

it("cancels a queued send when the profile changes during polling", async () => {
  const { pending, finish } = deferredSync();
  const request = requestMock()
    .mockResolvedValueOnce(connected)
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(initial);
  const view = render(<WavePilotPanel {...userScope} request={request} />);
  await screen.findByLabelText("Test message");
  change("Test message", "cancel me");
  await click("Send");
  view.rerender(
    <WavePilotPanel
      {...userScope}
      address={"0x" + "2".repeat(40)}
      request={request}
    />
  );
  await act(async () => finish(received));
  await screen.findByText("Join as guest");
  expect(request.mock.calls).toEqual([
    [{ op: "status" }],
    [{ op: "sync" }],
    [{ op: "status" }],
  ]);
  expect(screen.queryByText("hello")).not.toBeInTheDocument();
});

it("serializes a manual sync behind a poll and reports only the manual failure", async () => {
  const { pending, finish } = deferredSync();
  const request = requestMock()
    .mockResolvedValueOnce(connected)
    .mockReturnValueOnce(pending)
    .mockRejectedValueOnce(new Error("private failure"));
  render(<WavePilotPanel {...userScope} request={request} />);
  await screen.findByLabelText("Test message");
  change("Test message", "draft");
  await click("Sync now");
  fireEvent.focus(window);
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => finish(received));
  expect(request.mock.calls.slice(1)).toEqual([
    [{ op: "sync" }],
    [{ op: "sync" }],
  ]);
  expect(await screen.findByRole("alert")).not.toHaveTextContent(
    "private failure"
  );
  expect(screen.getByText("hello")).toBeInTheDocument();
  expect(screen.getByLabelText("Test message")).toHaveValue("draft");
});

describe("visible peer sync", () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const advance = async (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  it("unblocks a reopened chat after a lost Desktop reply", async () => {
    const { pending, finish } = deferredSync();
    const request = requestMock()
      .mockReturnValueOnce(pending)
      .mockResolvedValue(ready);
    const first = render(<WavePilotPanel {...userScope} request={request} />);
    await advance(0);
    expect(request).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<WavePilotPanel {...userScope} request={request} />);
    await advance(74000);
    expect(request).toHaveBeenCalledTimes(1);
    await advance(2000);
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => finish(received));
    expect(screen.getByLabelText("Test message")).toBeInTheDocument();
    expect(screen.queryByText("hello")).not.toBeInTheDocument();
  });
  it("clears a manual sync error after automatic recovery", async () => {
    const request = requestMock()
      .mockResolvedValueOnce(connected)
      .mockResolvedValueOnce(connected)
      .mockRejectedValueOnce(new Error("sync failed"))
      .mockResolvedValue(received);
    render(<WavePilotPanel {...userScope} request={request} />);
    await advance(0);
    await click("Sync now");
    await advance(0);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await advance(6100);
    expect(screen.getByText("hello")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("does not poll without contacts", async () => {
    const request = requestMock().mockResolvedValue(ready);
    render(<WavePilotPanel {...userScope} request={request} />);
    await screen.findByLabelText("Test message");
    fireEvent.focus(window);
    await advance(90000);
    expect(request).toHaveBeenCalledTimes(1);
    await click("Sync now");
    await advance(0);
    expect(request.mock.calls.slice(1)).toEqual([[{ op: "sync" }]]);
  });
  it("backs off quietly on thrown and unreachable replies, then recovers", async () => {
    const request = requestMock()
      .mockResolvedValueOnce(connected)
      .mockRejectedValueOnce(new Error("internal"))
      .mockResolvedValueOnce({ ...connected, reachable: 0 })
      .mockResolvedValue(received);
    render(<WavePilotPanel {...userScope} request={request} />);
    const box = await screen.findByLabelText("Test message");
    box.focus();
    change("Test message", "draft");
    await advance(7000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await advance(6000);
    expect(request).toHaveBeenCalledTimes(3);
    await advance(10000);
    expect(request).toHaveBeenCalledTimes(3);
    await advance(14000);
    expect(screen.getByText("hello")).toBeInTheDocument();
    expect(box).toHaveValue("draft");
    expect(box).toHaveFocus();
    const calls = request.mock.calls.length;
    await advance(6100);
    expect(request.mock.calls.length).toBeGreaterThan(calls);
  });
  it("pauses while hidden, offline, editing contacts or closed, catching up on return", async () => {
    const visibility = jest
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    const online = jest.spyOn(window.navigator, "onLine", "get");
    const request = requestMock().mockResolvedValue(connected);
    const view = render(<WavePilotPanel {...userScope} request={request} />);
    await screen.findByLabelText("Test message");
    await advance(90000);
    expect(request).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    await advance(0);
    expect(request).toHaveBeenCalledTimes(2);
    online.mockReturnValue(false);
    fireEvent(window, new Event("offline"));
    await advance(90000);
    expect(request).toHaveBeenCalledTimes(2);
    online.mockReturnValue(true);
    fireEvent(window, new Event("online"));
    await advance(0);
    expect(request).toHaveBeenCalledTimes(3);
    fireEvent.focus(window);
    await advance(0);
    expect(request).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByText("Device and relay contacts"));
    change("Relay contact cards", "");
    fireEvent.focus(window);
    await advance(90000);
    expect(request).toHaveBeenCalledTimes(4);
    await click("Undo edits");
    await advance(0);
    expect(request).toHaveBeenCalledTimes(5);
    view.unmount();
    fireEvent.focus(window);
    await advance(90000);
    expect(request).toHaveBeenCalledTimes(5);
  });
  it("waits for explicit refresh after an ambiguous send", async () => {
    const request = requestMock()
      .mockResolvedValueOnce(connected)
      .mockResolvedValueOnce(connected)
      .mockResolvedValueOnce({ ...connected, ok: false })
      .mockResolvedValue(connected);
    render(<WavePilotPanel {...userScope} request={request} />);
    await screen.findByLabelText("Test message");
    change("Test message", "uncertain");
    await click("Send");
    await screen.findByRole("alert");
    fireEvent.focus(window);
    await advance(90000);
    expect(request).toHaveBeenCalledTimes(3);
    await click("Refresh");
    await advance(0);
    expect(request.mock.calls.slice(3)).toEqual([
      [{ op: "status" }],
      [{ op: "sync" }],
    ]);
  });
});
