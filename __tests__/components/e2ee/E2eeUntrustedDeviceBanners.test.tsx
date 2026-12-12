import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { E2eeUntrustedDeviceBanners } from "@/components/e2ee/conversation/E2eeUntrustedDeviceBanners";
import { getNoticeText } from "@/components/e2ee/e2eeFormat";
import type { E2eeUntrustedDevice } from "@/lib/e2ee/types";
import {
  ALICE_ID,
  conversation,
  createFakeE2eeEngine,
  message,
  pqState,
  SELF_ID,
} from "./fakeE2eeEngine";

const WALLET = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
const KEY_ID = `0x${"5e".repeat(32)}`;
const SHORT = "0x7099…79C8";
const GHOST_KEY = `0x${"ab".repeat(32)}`;

describe("E2eeUntrustedDeviceBanners", () => {
  it("names the new wallet and adds the device on Add device", async () => {
    const engine = createFakeE2eeEngine();
    render(
      <E2eeUntrustedDeviceBanners
        engine={engine}
        selfProfileId={SELF_ID}
        conversation={conversation({
          untrustedDevices: [
            {
              profileId: ALICE_ID,
              deviceKey: GHOST_KEY,
              wallet: WALLET,
              reason: "new-wallet",
            },
          ],
        })}
      />
    );
    expect(
      screen.getByText(`alice has a device signed by a new wallet ${SHORT}.`)
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: `Add device signed by wallet ${SHORT}`,
      })
    );
    await waitFor(() =>
      expect(engine.trustDevice).toHaveBeenCalledWith(GHOST_KEY)
    );
    const ignore = screen.getByRole("button", {
      name: `Ignore device signed by wallet ${SHORT}`,
    });
    await waitFor(() => expect(ignore).toBeEnabled());
    fireEvent.click(ignore);
    await waitFor(() =>
      expect(engine.ignoreDevice).toHaveBeenCalledWith(GHOST_KEY)
    );
  });

  it("runs one decision at a time: a double click adds once and every action waits", async () => {
    const engine = createFakeE2eeEngine();
    let release: () => void = () => undefined;
    (engine.trustDevice as jest.Mock).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        })
    );
    const OTHER_KEY = `0x${"cd".repeat(32)}`;
    const OTHER_WALLET = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc";
    render(
      <E2eeUntrustedDeviceBanners
        engine={engine}
        selfProfileId={SELF_ID}
        conversation={conversation({
          untrustedDevices: [
            {
              profileId: ALICE_ID,
              deviceKey: GHOST_KEY,
              wallet: WALLET,
              reason: "new-wallet",
            },
            {
              profileId: ALICE_ID,
              deviceKey: OTHER_KEY,
              wallet: OTHER_WALLET,
              reason: "new-wallet",
            },
          ],
        })}
      />
    );
    const add = screen.getByRole("button", {
      name: `Add device signed by wallet ${SHORT}`,
    });
    fireEvent.click(add);
    fireEvent.click(add);
    expect(engine.trustDevice).toHaveBeenCalledTimes(1);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }
    fireEvent.click(
      screen.getByRole("button", {
        name: `Ignore device signed by wallet ${SHORT}`,
      })
    );
    expect(engine.ignoreDevice).not.toHaveBeenCalled();

    await act(async () => {
      release();
    });
    await waitFor(() => {
      for (const button of screen.getAllByRole("button")) {
        expect(button).toBeEnabled();
      }
    });
    expect(engine.trustDevice).toHaveBeenCalledTimes(1);
  });

  it("explains an unchecked contract-wallet signature on your own device", () => {
    render(
      <E2eeUntrustedDeviceBanners
        engine={createFakeE2eeEngine()}
        selfProfileId={SELF_ID}
        conversation={conversation({
          untrustedDevices: [
            {
              profileId: SELF_ID,
              deviceKey: GHOST_KEY,
              wallet: WALLET,
              reason: "unverified",
            },
          ],
        })}
      />
    );
    expect(
      screen.getByText(
        `You have a device signed by wallet ${SHORT}, and this device couldn’t check that signature.`
      )
    ).toBeInTheDocument();
  });

  describe("post-quantum device approval", () => {
    const OTHER_KEY = `0x${"cd".repeat(32)}`;
    const untrusted = (
      reason: E2eeUntrustedDevice["reason"],
      overrides: Partial<E2eeUntrustedDevice> = {}
    ): E2eeUntrustedDevice => ({
      profileId: ALICE_ID,
      deviceKey: GHOST_KEY,
      wallet: WALLET,
      reason,
      ...overrides,
    });

    it("says a person's new device waits for their approval, once per person, with nothing to do", () => {
      render(
        <E2eeUntrustedDeviceBanners
          engine={createFakeE2eeEngine({ pq: pqState({ enrolled: true }) })}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [
              untrusted("pq-unapproved"),
              untrusted("pq-unapproved", { deviceKey: OTHER_KEY }),
            ],
          })}
        />
      );
      expect(
        screen.getAllByText(
          "Waiting for alice to approve their new device on one of their other devices."
        )
      ).toHaveLength(1);
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("waits for your own approval on your own new device", () => {
      render(
        <E2eeUntrustedDeviceBanners
          engine={createFakeE2eeEngine()}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [
              untrusted("pq-unapproved", { profileId: SELF_ID }),
            ],
          })}
        />
      );
      expect(
        screen.getByText(
          "Waiting for you to approve your new device on one of your other devices."
        )
      ).toBeInTheDocument();
    });

    it("asks to accept a changed security key, and accepts exactly that key for the person", async () => {
      const engine = createFakeE2eeEngine({
        pq: pqState({
          needsAccept: [
            { profileId: ALICE_ID, reason: "replaced", enrolmentId: KEY_ID },
          ],
        }),
      });
      render(
        <E2eeUntrustedDeviceBanners
          engine={engine}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [untrusted("pq-new-key")],
          })}
        />
      );
      expect(
        screen.getByText("alice’s post-quantum protection changed.")
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Ask alice in person or in another app if they made this change to their post-quantum protection. Accept only if they did."
        )
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Add device/u })).toBeNull();
      fireEvent.click(
        screen.getByRole("button", {
          name: "Accept the change to alice’s post-quantum protection",
        })
      );
      await waitFor(() =>
        expect(engine.acceptPqKey).toHaveBeenCalledWith(ALICE_ID, KEY_ID)
      );
      expect(engine.trustDevice).not.toHaveBeenCalled();
      // Ignore is about the person's key change, not one device.
      const ignore = screen.getByRole("button", {
        name: "Ignore the change to alice’s post-quantum protection",
      });
      await waitFor(() => expect(ignore).toBeEnabled());
      fireEvent.click(ignore);
      await waitFor(() =>
        expect(engine.ignorePqKey).toHaveBeenCalledWith(ALICE_ID, KEY_ID)
      );
      expect(engine.ignoreDevice).not.toHaveBeenCalled();
    });

    it("offers no accept for a new key this device has not read yet", () => {
      render(
        <E2eeUntrustedDeviceBanners
          engine={createFakeE2eeEngine({ pq: pqState() })}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [untrusted("pq-new-key")],
          })}
        />
      );
      expect(
        screen.getByText(
          "This device is checking a change to alice’s post-quantum protection."
        )
      ).toBeVisible();
      expect(screen.queryByText(/Accept only if/u)).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it.each([
      [
        "late" as const,
        "You turned on post-quantum protection on another device after the cutoff.",
      ],
      [
        "replaced" as const,
        "Your post-quantum protection changed on another device.",
      ],
    ])("says what changed about your own key (%s)", async (reason, text) => {
      const engine = createFakeE2eeEngine({
        pq: pqState({
          needsAccept: [{ profileId: SELF_ID, reason, enrolmentId: KEY_ID }],
        }),
      });
      render(
        <E2eeUntrustedDeviceBanners
          engine={engine}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [untrusted("pq-new-key", { profileId: SELF_ID })],
          })}
        />
      );
      expect(screen.getByText(text)).toBeVisible();
      expect(
        screen.getByText("Accept it only if you made that change.")
      ).toBeVisible();
      fireEvent.click(
        screen.getByRole("button", { name: /^Accept the change to/u })
      );
      await waitFor(() =>
        expect(engine.acceptPqKey).toHaveBeenCalledWith(SELF_ID, KEY_ID)
      );
    });

    it("names a protection turned on after the cutoff", () => {
      render(
        <E2eeUntrustedDeviceBanners
          engine={createFakeE2eeEngine({
            pq: pqState({
              needsAccept: [
                { profileId: ALICE_ID, reason: "late", enrolmentId: KEY_ID },
              ],
            }),
          })}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [untrusted("pq-new-key")],
          })}
        />
      );
      expect(
        screen.getByText(
          "alice turned on post-quantum protection after the cutoff."
        )
      ).toBeInTheDocument();
    });

    it("says why a person without protection can't add a device after the cutoff", () => {
      render(
        <E2eeUntrustedDeviceBanners
          engine={createFakeE2eeEngine()}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [untrusted("pq-not-enrolled")],
          })}
        />
      );
      expect(
        screen.getByText(
          "alice’s new device can’t join this chat. Ask them to turn on post-quantum protection in Devices & security."
        )
      ).toBeInTheDocument();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("shows a failed accept and lets it be tried again", async () => {
      const engine = createFakeE2eeEngine({
        pq: pqState({
          needsAccept: [
            { profileId: ALICE_ID, reason: "replaced", enrolmentId: KEY_ID },
          ],
        }),
      });
      (engine.acceptPqKey as jest.Mock).mockRejectedValueOnce(
        new Error("E2EE_PQ_KEY_CHANGED")
      );
      render(
        <E2eeUntrustedDeviceBanners
          engine={engine}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [untrusted("pq-new-key")],
          })}
        />
      );
      expect(
        screen.getByText("alice’s post-quantum protection changed.")
      ).toBeVisible();
      fireEvent.click(
        screen.getByRole("button", {
          name: "Accept the change to alice’s post-quantum protection",
        })
      );
      expect(
        await screen.findByText("Couldn’t update the device. Try again.")
      ).toBeVisible();
    });
  });

  describe("a member's key change with no device of theirs waiting here (v1.6)", () => {
    const WALLET_LINE =
      "alice turned on post-quantum protection with a wallet this device hasn’t seen for them.";
    const keyChange = pqState({
      enrolled: true,
      needsAccept: [
        { profileId: ALICE_ID, reason: "wallet", enrolmentId: KEY_ID },
      ],
    });

    it("offers Accept and Ignore of exactly that key in the chat", async () => {
      const engine = createFakeE2eeEngine({ pq: keyChange });
      render(
        <E2eeUntrustedDeviceBanners
          engine={engine}
          selfProfileId={SELF_ID}
          conversation={conversation()}
        />
      );
      expect(screen.getByText(WALLET_LINE)).toBeInTheDocument();
      expect(
        screen.getByText(
          "Ask alice in person or in another app if they made this change to their post-quantum protection. Accept only if they did."
        )
      ).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", {
          name: "Accept the change to alice’s post-quantum protection",
        })
      );
      await waitFor(() =>
        expect(engine.acceptPqKey).toHaveBeenCalledWith(ALICE_ID, KEY_ID)
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", {
            name: "Ignore the change to alice’s post-quantum protection",
          })
        ).toBeEnabled()
      );
      fireEvent.click(
        screen.getByRole("button", {
          name: "Ignore the change to alice’s post-quantum protection",
        })
      );
      await waitFor(() =>
        expect(engine.ignorePqKey).toHaveBeenCalledWith(ALICE_ID, KEY_ID)
      );
      expect(engine.trustDevice).not.toHaveBeenCalled();
    });

    it("shows it once when a new device of theirs waits for the same key", () => {
      render(
        <E2eeUntrustedDeviceBanners
          engine={createFakeE2eeEngine({ pq: keyChange })}
          selfProfileId={SELF_ID}
          conversation={conversation({
            untrustedDevices: [
              {
                profileId: ALICE_ID,
                deviceKey: GHOST_KEY,
                wallet: WALLET,
                reason: "pq-new-key",
              },
            ],
          })}
        />
      );
      expect(screen.getAllByText(WALLET_LINE)).toHaveLength(1);
      expect(
        screen.getAllByRole("button", {
          name: "Accept the change to alice’s post-quantum protection",
        })
      ).toHaveLength(1);
    });

    it("says the accept failed, and leaves out people not in this chat", async () => {
      const engine = createFakeE2eeEngine({
        pq: pqState({
          enrolled: true,
          needsAccept: [
            { profileId: ALICE_ID, reason: "late", enrolmentId: KEY_ID },
            {
              profileId: "profile-carol",
              reason: "replaced",
              enrolmentId: KEY_ID,
            },
          ],
        }),
      });
      (engine.acceptPqKey as jest.Mock).mockRejectedValueOnce(
        new Error("E2EE_PQ_KEY_CHANGED")
      );
      render(
        <E2eeUntrustedDeviceBanners
          engine={engine}
          selfProfileId={SELF_ID}
          conversation={conversation()}
        />
      );
      expect(
        screen.getByText(
          "alice turned on post-quantum protection after the cutoff."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/post-quantum protection changed/u)).toBeNull();
      fireEvent.click(
        screen.getByRole("button", {
          name: "Accept the change to alice’s post-quantum protection",
        })
      );
      expect(
        await screen.findByText(
          "Couldn’t update post-quantum protection. Try again."
        )
      ).toBeInTheDocument();
    });
  });

  it("renders nothing without untrusted devices", () => {
    const { container } = render(
      <E2eeUntrustedDeviceBanners
        engine={createFakeE2eeEngine()}
        selfProfileId={SELF_ID}
        conversation={conversation()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the signing wallet in the device-added notice", () => {
    const notice = message({
      id: "n",
      kind: "notice",
      senderProfileId: SELF_ID,
      notice: {
        type: "device_added",
        actorProfileId: SELF_ID,
        targetProfileIds: [ALICE_ID],
        detail: WALLET,
      },
    });
    expect(
      getNoticeText("en-US", notice, conversation().members, SELF_ID)
    ).toBe(`alice added a device signed by wallet ${SHORT}`);
  });
});
