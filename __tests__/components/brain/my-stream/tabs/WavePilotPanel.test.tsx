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
    .mockResolvedValueOnce({ ...ready, contacts: [card] });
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
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  change("Relay contact cards", "127.0.0.1:65536#1234");
  expect(
    screen.getByLabelText("Relay contact cards")
  ).toHaveAccessibleDescription(/IPv4/);
  change("Relay contact cards", card);
  await click("Save contacts");
  expect(request).toHaveBeenLastCalledWith({ op: "relays", contacts: [card] });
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
    await screen.findByText("Join as guest");
    await act(async () =>
      resolve({
        ...ready,
        messages: [
          { sender: 1, text: "stale reply", pending: false, copies: 0 },
        ],
      })
    );
    expect(screen.queryByText("stale reply")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Test message")).not.toBeInTheDocument();
  }
);
