import type { PeerView } from "./public-head";
import {
  readPublicPost,
  type PublicPacket,
  type PublicPost,
} from "./public-packet";

const MAX_POSTS = 128;
const MAX_CLOCK_WAIT_MS = 2000;

function comparePosts(a: PublicPost, b: PublicPost) {
  if (a.claimedAt !== b.claimedAt) return a.claimedAt - b.claimedAt;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

// A sender's clock can run slightly ahead. Wait for the local clock without
// changing the grant, receipt or event validation times.
function clockWait() {
  const waiting = new Set<() => void>();
  function until(delay: number) {
    return new Promise<void>((resolve) => {
      function finish() {
        clearTimeout(timer);
        waiting.delete(finish);
        resolve();
      }
      const timer = setTimeout(finish, delay);
      waiting.add(finish);
    });
  }
  function cancel() {
    for (const finish of waiting) finish();
  }
  return { until, cancel };
}

export function peerTimeline() {
  const packets = new Map<string, PublicPacket>();
  const posts = new Map<string, PublicPost>();
  const pending = new Set<PublicPacket>();
  const wait = clockWait();
  let generation: number | null = null;
  let epoch = 0;

  function clear() {
    ++epoch;
    generation = null;
    wait.cancel();
    pending.clear();
    packets.clear();
    posts.clear();
  }

  function list() {
    return Object.freeze([...posts.values()].sort(comparePosts));
  }

  function save(result: PublicPost, packet: PublicPacket) {
    if (posts.has(result.id)) return;
    packets.set(result.id, packet);
    posts.set(result.id, result);
    if (posts.size > MAX_POSTS) {
      const first = list()[0];
      if (first) {
        packets.delete(first.id);
        posts.delete(first.id);
      }
    }
  }

  async function receive(view: PeerView, packet: PublicPacket) {
    const delay = packet.event.claimed_time - Date.now();
    if (!view.current() || delay > MAX_CLOCK_WAIT_MS) return false;
    generation ??= view.generation;
    if (generation !== view.generation) return false;
    const captured = epoch;
    const live = () => captured === epoch && view.current();
    pending.add(packet);
    if (delay > 0) await wait.until(delay);
    if (!live()) return false;
    const result = await readPublicPost(view, packet);
    if (!live()) return false;
    pending.delete(packet);
    if (!result) return false;
    save(result, packet);
    return true;
  }

  async function renew(view: PeerView) {
    // A replacement observation can retire the old view in the middle of
    // signature verification. Recheck those bytes under the new observation.
    // No result, verified or pending, survives a change of roster.
    const prior =
      generation === view.generation ? [...packets.values(), ...pending] : [];
    clear();
    const captured = epoch;
    for (const entry of prior) {
      if (captured !== epoch || !view.current()) return false;
      await receive(view, entry);
    }
    return captured === epoch && view.current();
  }

  const earliestExpiry = () =>
    Math.min(...[...packets.values()].map((p) => p.grant.expires_at));
  return Object.freeze({ clear, receive, renew, list, earliestExpiry });
}
