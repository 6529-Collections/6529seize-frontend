/** In-process client integration fixture. Simulates an authenticated signed
 * notice inbox with a controllable clock. Membership drift and lock ordering
 * are exercised by the separate API integration tests against MySQL. */
const { hashTypedData, recoverTypedDataAddress } = require("viem");
const { randomBytes } = require("node:crypto");
const random = () => "0x" + randomBytes(32).toString("hex");
const WAIT = 48 * 60 * 60 * 1000;
const intentFields = [
  ["action", "string"],
  ["profile", "string"],
  ["requestId", "bytes32"],
  ["deviceKey", "bytes32"],
  ["rootKeyHash", "bytes32"],
  ["primaryWallet", "address"],
  ["backupId", "string"],
  ["actor", "string"],
  ["challenge", "bytes32"],
].map(([name, type]) => ({ name, type }));

function fakeFirstInbox({
  s,
  now,
  domain,
  conflict,
  verify,
  verifyDevice,
  active,
  save,
}) {
  const entries = new Map();
  const wallets = (p) => [...(s.wallets.get(p) ?? [])];
  const primary = (p) => wallets(p)[0] ?? null;
  // A new membership needs a full observation period. The database
  // rehearsal separately exercises trigger continuity and writer locks.
  const observed = new Map();
  const primaries = new Map();
  function mature(p) {
    const current = primaries.get(p);
    if (!current || current.wallet !== primary(p)) {
      primaries.set(p, { wallet: primary(p), since: now() });
      return false;
    }
    return now() - current.since >= WAIT;
  }
  function pending(p) {
    const notice = entries.get(p)?.notice;
    return (
      !!notice &&
      ["pending", "waiting", "ready"].includes(notice.status) &&
      now() < notice.expires_at
    );
  }
  function membershipChanged(p) {
    observed.delete(p);
    if (primaries.get(p)?.wallet !== primary(p)) primaries.delete(p);
    const n = entries.get(p)?.notice;
    if (n && ["pending", "waiting", "ready"].includes(n.status)) {
      n.status = "frozen";
      n.confirm_challenge = null;
    }
  }
  function otherWallets(p) {
    if (!observed.has(p)) observed.set(p, now());
    return now() - observed.get(p) >= WAIT ? wallets(p).slice(1) : [];
  }
  const eligible = (p) =>
    active(p)
      .filter((d) => d.created_at <= now() - WAIT)
      .map((d) => d.device_key);
  const enabled = () => s.pqEnrolmentEnabled === true;
  function read(p, key) {
    const primaryReady = mature(p);
    const signers = otherWallets(p);
    const n = entries.get(p)?.notice;
    if (n && ["pending", "waiting", "ready"].includes(n.status)) {
      if (now() >= n.expires_at) n.status = "expired";
      else if (
        n.status === "waiting" &&
        now() >= n.confirm_after &&
        enabled()
      ) {
        n.status = "ready";
        n.confirm_challenge = random();
      }
      if (n.status !== "ready") n.confirm_challenge = null;
    }
    return {
      version: 1,
      profile_id: p,
      enabled: enabled(),
      primary_wallet: primary(p),
      has_independent_proof: n
        ? n.eligible_actors.length > 0
        : primaryReady &&
          (signers.length > 0 || (!!key && eligible(p).some((k) => k !== key))),
      request: n
        ? { ...n, confirm_challenge: enabled() ? n.confirm_challenge : null }
        : null,
    };
  }
  async function proof(p, n, action, actor, challenge, signature) {
    const data = {
      domain,
      primaryType: "PqFirstEnrolmentIntent",
      types: { PqFirstEnrolmentIntent: intentFields },
      message: {
        action,
        profile: p,
        requestId: n.request_id,
        deviceKey: n.device_key,
        rootKeyHash: n.root_key_hash,
        primaryWallet: n.primary_wallet,
        backupId: n.expected_backup_id,
        actor,
        challenge,
      },
    };
    if (actor.length === 66) {
      const hex = "0x" + Buffer.from(signature, "base64").toString("hex");
      if (!verifyDevice(actor, hashTypedData(data), hex)) conflict("proof");
    } else {
      const signer = await recoverTypedDataAddress({ ...data, signature });
      if (signer.toLowerCase() !== actor) conflict("proof");
    }
  }
  async function request(p, body) {
    if (!enabled()) conflict("enrolment_disabled");
    if (!mature(p)) conflict("independent_proof_required");
    if (s.pqEnrolments.has(p) || entries.has(p)) conflict("enrolled");
    const { proposal, device_key: key } = body;
    const checked = await verify(p, proposal);
    const f = checked.fields;
    if (
      !proposal.expected_backup_id ||
      proposal.expected_backup_id !== s.pqActiveBackups.get(p)
    )
      conflict("backup_changed");
    if (f.wallet !== primary(p) || !proposal.device_keys.includes(key))
      conflict("primary");
    const n = {
      request_id: checked.enrolmentId,
      device_key: key,
      root_key_hash: f.root_key_hash,
      primary_wallet: f.wallet,
      expected_backup_id: proposal.expected_backup_id,
      status: "pending",
      created_at: now(),
      expires_at: now() + 7 * 86400000,
      confirm_after: null,
      acknowledged_by: null,
      challenge: random(),
      confirm_challenge: null,
      eligible_actors: [
        ...otherWallets(p),
        ...eligible(p).filter((k) => k !== key),
      ],
      cancel_actors: [...wallets(p), ...active(p).map((d) => d.device_key)],
    };
    if (n.eligible_actors.length === 0) conflict("no_proof");
    await proof(p, n, "request", primary(p), f.nonce, body.signature);
    entries.set(p, { notice: n, checked, proposal });
    return read(p);
  }
  async function act(p, body) {
    const { actor, action, challenge, signature } = body;
    read(p);
    const entry = entries.get(p);
    const n = entry?.notice;
    if (
      !n ||
      body.request_id !== n.request_id ||
      !["pending", "waiting", "ready"].includes(n.status)
    )
      conflict("request");
    if (
      (action === "confirm" ? n.confirm_challenge : n.challenge) !== challenge
    )
      conflict("challenge");
    await proof(p, n, action, actor, challenge, signature);
    if (action === "cancel" && n.cancel_actors.includes(actor)) {
      n.status = "cancelled";
    } else {
      if (!enabled() || !n.eligible_actors.includes(actor)) conflict("actor");
      if (action === "acknowledge" && n.status === "pending") {
        if (now() + WAIT >= n.expires_at) conflict("too_late");
        n.acknowledged_by = actor;
        n.confirm_after = now() + WAIT;
        n.status = "waiting";
      } else if (
        action === "confirm" &&
        n.status === "ready" &&
        actor === n.acknowledged_by
      ) {
        save(p, entry.proposal, entry.checked);
        n.status = "activated";
      } else conflict("decision");
    }
    n.confirm_challenge = null;
    return read(p);
  }
  return { read, request, act, membershipChanged, pending };
}
module.exports = { fakeFirstInbox };
