import type { SignAppGrant } from "@/components/auth/authAppSignedMessagesGrant";
import { SIGNING_EXPIRY_MARGIN_MS } from "@/lib/device-signing/device-key-store";
import type { PeerAccount } from "./public-account";
import {
  consentState,
  linkedPeer,
  onPeerWithdrawal,
  peerPaused,
  readPeerDevice,
  type PeerDevice,
} from "./public-device";
import { joinPeer, leavePeer, verifyMembership } from "./public-enrollment";
import { bindPeerView, createPeerVerifier, type PeerView } from "./public-head";
import type { PeerInstallation } from "./public-installation";
import type { PublicPacket, PublicPost } from "./public-packet";
import { publishPeerPost, type PostResult } from "./public-publish";
import { openPeerRelay, type PeerRelay } from "./public-relay";
import { peerTimeline } from "./public-timeline";

type Phase =
  | "paused"
  | "pending"
  | "checking"
  | "join"
  | "joining"
  | "connected"
  | "sending"
  | "leaving"
  | "left"
  | "offline";
type Notice =
  | "sessionEnded"
  | "clockMismatch"
  | "accessDenied"
  | "membershipInactive"
  | "joinFailed"
  | "leaveFailed"
  | "notSent"
  | null;
type Verifier = ReturnType<typeof createPeerVerifier>;
type Notify = () => void;

export interface PanelState {
  readonly phase: Phase;
  readonly notice: Notice;
  readonly deliveryUncertain: boolean;
  readonly canLeave: boolean;
  readonly peers: number;
  readonly generation: number | null;
  readonly posts: readonly PublicPost[];
}

export const initialPanel: PanelState = Object.freeze({
  phase: "pending",
  notice: null,
  deliveryUncertain: false,
  canLeave: false,
  peers: 0,
  generation: null,
  posts: Object.freeze([]),
});

const REFRESH = 20_000;
const MAX_IN_FLIGHT = 160;
const MAX_RECONNECTS = 3;

type Work = Readonly<{ life: AbortController; authority: Verifier }>;

export class PublicPanel {
  private readonly observers = new Set<Notify>();
  private readonly timeline = peerTimeline();
  private state: PanelState = initialPanel;
  private step: Work | null = null;
  private view: PeerView | null = null;
  private device: PeerDevice | undefined;
  private relay: PeerRelay | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  private detach: Notify | null = null;
  private active = false;
  private refreshing = false;
  private outstanding = 0;
  private joinedId: string | null = null;
  private lostCount = 0;

  public constructor(
    private owner: PeerAccount,
    private readonly installation: PeerInstallation,
    private readonly sign: SignAppGrant,
    private readonly eligible: () => boolean
  ) {}

  public readonly snapshot = () => this.state;
  public readonly subscribe = (onUpdate: Notify) => {
    this.observers.add(onUpdate);
    return () => {
      this.observers.delete(onUpdate);
    };
  };

  public start() {
    if (this.active || this.owner.signal.aborted) return;
    this.active = true;
    this.owner.signal.addEventListener("abort", this.onOwnerLoss, {
      once: true,
    });
    this.detach = onPeerWithdrawal(() => {
      if (this.state.phase !== "leaving") this.hold(false);
    });
    this.open();
  }

  private stop() {
    this.active = false;
    this.detach?.();
    this.detach = null;
    this.owner.signal.removeEventListener("abort", this.onOwnerLoss);
    this.endStep();
    this.device = undefined;
    this.joinedId = null;
    this.owner.close();
  }

  public readonly close = () => {
    this.stop();
    this.state = { ...initialPanel, phase: "offline", notice: "sessionEnded" };
    for (const update of this.observers) update();
  };

  private readonly onOwnerLoss = () => {
    const background = this.owner.background;
    if (!background || this.state.notice === "sessionEnded") {
      this.close();
      return;
    }
    const uncertain =
      this.state.phase === "sending" || this.state.deliveryUncertain;
    this.stop();
    this.state = {
      ...initialPanel,
      phase: "paused",
      deliveryUncertain: uncertain,
    };
    try {
      // Account invalidation discards the hidden draft. Visibility alone
      // never starts a request or restores any prior authorization.
      this.detach = background.watch(this.close);
    } catch {
      this.close();
      return;
    }
    for (const update of this.observers) update();
  };

  private update(
    phase: Phase,
    notice: Notice = this.state.notice,
    deliveryUncertain = this.state.deliveryUncertain
  ) {
    if (!this.active) return;
    const ready = phase === "connected" || phase === "sending";
    const pausedPosts =
      phase === "checking" ? this.state.posts : initialPanel.posts;
    this.state = Object.freeze({
      phase,
      notice,
      deliveryUncertain,
      canLeave: !!this.joinedId && phase !== "leaving" && this.owner.current(),
      peers: ready ? (this.view?.size ?? 0) : 0,
      generation: this.view?.generation ?? null,
      posts: ready ? this.timeline.list() : pausedPosts,
    });
    for (const notify of this.observers) notify();
  }

  private endStep() {
    const step = this.step;
    this.step = null;
    this.view = null;
    this.refreshing = false;
    this.outstanding = 0;
    globalThis.clearTimeout(this.refreshTimer);
    globalThis.clearTimeout(this.expiryTimer);
    this.relay?.close();
    this.relay = null;
    step?.life.abort();
    step?.authority?.close();
    this.timeline.clear();
  }

  private live(step: Work) {
    return (
      this.active &&
      this.step === step &&
      !step.life.signal.aborted &&
      this.owner.current()
    );
  }

  private hold(
    reconnect: boolean,
    notice: Notice = this.state.notice === "membershipInactive"
      ? null
      : this.state.notice
  ) {
    const failure = reconnect ? this.step?.authority?.failure : null;
    const uncertain =
      this.state.phase === "sending" || this.state.deliveryUncertain;
    this.endStep();
    this.update("pending", notice, uncertain);
    if (
      reconnect &&
      this.active &&
      this.owner.current() &&
      this.lostCount < MAX_RECONNECTS
    ) {
      this.lostCount++;
      this.refreshTimer = setTimeout(() => this.open(), 750 * this.lostCount);
    } else {
      this.update("offline", this.state.notice ?? failure ?? null);
    }
  }

  private fail(step: Work) {
    if (this.step !== step) return;
    if (this.state.phase === "joining") {
      this.hold(false, "joinFailed");
      return;
    }
    this.hold(true);
  }

  private open() {
    if (!this.active || !this.owner.current()) return;
    this.endStep();
    this.update(
      "pending",
      this.state.notice === "clockMismatch" ||
        this.state.notice === "accessDenied" ||
        this.state.notice === "membershipInactive"
        ? null
        : this.state.notice
    );
    const step = {
      life: new AbortController(),
      authority: createPeerVerifier(this.owner, this.installation),
    };
    this.step = step;
    step.authority?.watch(() => this.fail(step));
    void this.load(step).catch(() => this.fail(step));
  }

  private async load(step: Work) {
    const device = await readPeerDevice(this.owner.route, this.owner.viewer);
    if (!this.live(step)) return;
    this.device = device;
    const state = consentState(device);
    this.joinedId =
      state && state !== "withdrawn" && device?.grant?.revoked_at === null
        ? device.grant.id
        : null;
    if (
      this.joinedId &&
      (state === "withdrawing" || peerPaused(this.joinedId))
    ) {
      this.hold(false, "leaveFailed");
      return;
    }
    if (!step.authority) {
      this.hold(false, "sessionEnded");
      return;
    }
    if (!this.eligible()) {
      this.hold(false);
      return;
    }
    const grant = device?.grant;
    if (grant?.revoked_at === null && state !== "withdrawn") {
      const remaining = grant.expires_at - Date.now();
      if (remaining > 0 && remaining <= SIGNING_EXPIRY_MARGIN_MS) {
        // Do not replace a live grant or try to post in the signing margin.
        // Re-read the device at expiry and wait for an explicit new Join.
        this.endStep();
        this.update("pending");
        this.refreshTimer = setTimeout(() => this.open(), remaining);
        return;
      }
    }
    await this.refresh(step);
  }

  private readonly eligibleDevice = () => {
    const device = this.device;
    const grant = device?.grant;
    return (
      !!grant &&
      this.eligible() &&
      linkedPeer(device, grant.id) &&
      grant.expires_at > Date.now() + SIGNING_EXPIRY_MARGIN_MS
    );
  };

  private async authorize(step: Work, view: PeerView, device: PeerDevice) {
    // Check an empty roster only on the final attempt, to distinguish an
    // inactive enrollment from a temporary loss. Never authorize an empty view.
    const explain = this.lostCount >= MAX_RECONNECTS && !this.state.notice;
    if (!this.eligible() || (view.size < 1 && !explain)) return false;
    const signal = step.life.signal;
    const member = await verifyMembership(
      { owner: this.owner, view, signal, permitted: this.eligibleDevice },
      device,
      explain
        ? () => {
            if (this.live(step) && view.current() && this.eligibleDevice())
              this.hold(false, "membershipInactive");
          }
        : undefined
    );
    if (!member || view.size < 1) return false;
    if (!this.live(step) || !view.current() || !this.eligible()) return false;
    const relay =
      this.relay ??
      openPeerRelay(
        this.owner,
        signal,
        (packet) => this.receive(step, packet),
        () => this.fail(step),
        this.eligibleDevice
      );
    this.relay = relay;
    if (
      !this.eligibleDevice() ||
      !(await relay.authorize(view)) ||
      !this.eligibleDevice()
    )
      return false;
    return (
      this.live(step) && view.current() && relay.ready() && this.eligible()
    );
  }

  private installView(step: Work, prior: PeerView | null, view: PeerView) {
    if (prior && prior.generation !== view.generation) {
      this.update("pending");
      this.relay?.close();
      this.relay = null;
      this.timeline.clear();
    }
    this.view = view;
    view.watch(() => {
      if (this.live(step) && this.view === view && !this.refreshing)
        this.fail(step);
    });
  }

  private async refresh(step: Work) {
    if (!this.live(step) || this.refreshing) return;
    if (this.state.phase === "sending" || this.state.phase === "joining") {
      this.refreshTimer = setTimeout(() => this.renew(step), 1000);
      return;
    }
    const prior = this.view;
    const checking = this.state.phase === "connected";
    // Keep the existing log during a routine renewal only while the current
    // subscription is valid. A change of generation or any loss clears it.
    if (checking && (!prior?.current() || !this.eligibleDevice())) {
      this.fail(step);
      return;
    }
    this.refreshing = true;
    this.update(checking ? "checking" : "pending");
    const observation = await step.authority?.observe(step.life.signal);
    if (!this.live(step)) return;
    const view = observation && bindPeerView(this.owner, observation);
    if (!view) {
      this.fail(step);
      return;
    }
    this.installView(step, prior, view);
    if (!this.live(step)) return;
    const device = this.device;
    if (
      !device?.grant ||
      !linkedPeer(device, device.grant.id) ||
      device.grant.expires_at <= Date.now()
    ) {
      this.refreshing = false;
      this.update("join");
    } else {
      if (
        !(await this.authorize(step, view, device)) ||
        !(await this.timeline.renew(view)) ||
        !this.live(step) ||
        !view.current() ||
        !this.eligibleDevice()
      ) {
        this.fail(step);
        return;
      }
      this.refreshing = false;
      this.lostCount = 0;
      this.update("connected");
      this.checkExpiry(step);
    }
    this.scheduleRefresh(step, view);
  }

  private scheduleRefresh(step: Work, view: PeerView) {
    if (!this.live(step) || this.view !== view) return;
    const next = Math.min(REFRESH, view.validUntilMs - Date.now() - 2000);
    if (next <= 0) {
      this.fail(step);
      return;
    }
    this.refreshTimer = setTimeout(() => this.renew(step), next);
  }

  private renew(step: Work) {
    void this.refresh(step).catch(() => this.fail(step));
  }

  private checkExpiry(step: Work) {
    globalThis.clearTimeout(this.expiryTimer);
    const own = this.device?.grant?.expires_at;
    if (own === undefined) return;
    const delay =
      Math.min(this.timeline.earliestExpiry(), own - SIGNING_EXPIRY_MARGIN_MS) -
      Date.now();
    if (delay <= 0) {
      this.fail(step);
      return;
    }
    this.expiryTimer = setTimeout(() => this.fail(step), delay);
  }

  private receive(step: Work, packet: PublicPacket) {
    const view = this.view;
    if (!view || !this.live(step) || !view.current()) return;
    if (++this.outstanding > MAX_IN_FLIGHT) {
      this.fail(step);
      return;
    }
    void this.timeline
      .receive(view, packet)
      .then((valid) => {
        if (
          valid &&
          this.live(step) &&
          this.view === view &&
          view.current() &&
          !this.refreshing
        ) {
          if (!this.eligibleDevice()) {
            this.fail(step);
            return;
          }
          this.update(this.state.phase);
          this.checkExpiry(step);
        }
      })
      .catch(() => this.fail(step))
      .finally(() => {
        if (this.step === step) this.outstanding--;
      });
  }

  public suspend() {
    if (this.active && this.state.phase !== "leaving") this.hold(false);
  }

  public readonly retry = () => {
    if (this.state.phase === "paused") {
      if (!this.eligible()) return;
      const next = this.owner.background?.reopen();
      if (!next) {
        this.close();
        return;
      }
      this.detach?.();
      this.owner = next;
      this.lostCount = 0;
      this.start();
      return;
    }
    if (
      !this.active ||
      this.state.notice === "sessionEnded" ||
      (this.state.phase !== "offline" && this.state.phase !== "left")
    )
      return;
    this.lostCount = 0;
    this.open();
  };

  public readonly join = async () => {
    const { step, view, owner } = this;
    if (
      !step ||
      !view ||
      this.state.phase !== "join" ||
      !this.live(step) ||
      !view.current() ||
      !this.eligible()
    )
      return false;
    this.update("joining", null);
    globalThis.clearTimeout(this.refreshTimer);
    try {
      const ownLinkPrincipal = this.installation.ownLinkPrincipal(
        owner.viewer.address
      );
      const ok = await joinPeer(
        {
          owner,
          view,
          ownLinkPrincipal,
          signal: step.life.signal,
          permitted: this.eligible,
        },
        this.sign
      );
      if (!this.live(step)) return false;
      if (!ok) this.update("pending", "joinFailed");
      this.open();
      return ok;
    } catch {
      if (this.live(step)) {
        this.update("pending", "joinFailed");
        this.open();
      }
      return false;
    }
  };

  public readonly leave = async () => {
    const id = this.joinedId;
    if (
      !id ||
      !this.owner.current() ||
      !this.active ||
      this.state.phase === "leaving"
    )
      return false;
    this.endStep();
    const step = { life: new AbortController(), authority: null };
    this.step = step;
    this.update("leaving", null);
    let ok = false;
    try {
      ok = await leavePeer(this.owner, id, step.life.signal);
    } catch {
      ok = false;
    }
    if (!this.live(step)) return false;
    this.endStep();
    if (ok) {
      this.joinedId = null;
      this.device = undefined;
      this.update("left");
    } else this.update("offline", "leaveFailed");
    return ok;
  };

  public readonly send = async (text: string): Promise<PostResult> => {
    const { step, view, device, relay, owner } = this;
    if (
      !step ||
      !view ||
      !device ||
      !relay ||
      this.state.phase !== "connected" ||
      !this.live(step) ||
      !this.eligible() ||
      !view.current() ||
      !relay.ready()
    )
      return "held";
    this.update("sending", null, false);
    let result: PostResult;
    try {
      const gated = {
        ready: () => this.eligibleDevice() && relay.ready(),
        submit: (...args: Parameters<PeerRelay["submit"]>) =>
          relay.submit(...args),
      };
      result = await publishPeerPost(
        {
          owner,
          view,
          signal: step.life.signal,
          permitted: this.eligibleDevice,
        },
        gated,
        device,
        text
      );
    } catch {
      result = "held";
    }
    if (!this.live(step) || !view.current()) return "uncertain";
    if (!this.eligibleDevice()) {
      this.fail(step);
      return "uncertain";
    }
    if (result === "accepted") this.update("connected");
    else if (result === "uncertain") this.hold(false);
    else {
      this.update("pending", "notSent");
      this.open();
    }
    return result;
  };
}
