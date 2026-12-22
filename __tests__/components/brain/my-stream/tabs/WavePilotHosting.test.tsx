import { fireEvent, render, screen } from "@testing-library/react";
import {
  PilotContacts,
  PilotPairing,
} from "@/components/brain/my-stream/tabs/WavePilotPairing";
import type { WavePilotResponse } from "@/types/desktop-shell";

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

function setup(state: WavePilotResponse) {
  const run = jest.fn().mockResolvedValue(true);
  const props = { state, locale: "en-US" as const, run };
  render(
    <>
      <PilotContacts {...props} edits={null} onChange={jest.fn()} />
      <PilotPairing {...props} />
    </>
  );
  return run;
}

it("explains hosting and shared network details before either role opts in", () => {
  const run = setup({ ...initial, hosting: "prepared" });
  expect(
    screen.getByText(/runs a relay for them while this test session is active/)
  ).toBeVisible();
  expect(
    screen.getByText(/private network addresses and public device pins/)
  ).toBeVisible();
  expect(
    screen.getByText("Device and relay contacts").parentElement
  ).not.toHaveAttribute("open");
  expect(screen.getByRole("button", { name: "Join as guest" })).toBeEnabled();
  expect(run).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Start as founder" }));
  const code = "ab".repeat(16384);
  fireEvent.change(screen.getByLabelText("Guest 1 package"), {
    target: { value: code },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create conversation" }));
  expect(run.mock.calls).toEqual([[{ op: "found", packages: [code] }]]);
});

it("passes a single welcome code unchanged without saving contacts or confirming", () => {
  const run = setup({
    ...initial,
    hosting: "prepared",
    phase: "joining",
    package: "aabb",
  });
  expect(screen.getByLabelText("Your package")).toHaveValue("aabb");
  const code = "de".repeat(65536);
  const welcome = screen.getByLabelText("Welcome code");
  fireEvent.change(welcome, { target: { value: code + "00" } });
  const open = screen.getByRole("button", { name: "Open invitation" });
  expect(open).toBeDisabled();
  fireEvent.change(welcome, { target: { value: code } });
  fireEvent.click(open);
  expect(run.mock.calls).toEqual([[{ op: "join", welcome: code }]]);
});

it.each([undefined, "off", "unavailable"] as const)(
  "keeps manual contacts available when hosting is %s",
  (hosting) => {
    setup({ ...initial, phase: "ready", hosting });
    expect(
      screen.getByText(
        hosting === "unavailable"
          ? /can’t run its relay/
          : /Relay hosting is off/
      )
    ).toBeVisible();
    fireEvent.click(screen.getByText("Device and relay contacts"));
    expect(screen.getByLabelText("Relay contact cards")).toBeEnabled();
  }
);

it("shows active relay status without exposing the pin in the notice", () => {
  setup({ ...initial, phase: "ready", hosting: "online" });
  expect(
    screen.getByText(/running a relay for your paired devices/)
  ).toBeVisible();
  expect(screen.getByLabelText("Public device pin")).not.toBeVisible();
});
