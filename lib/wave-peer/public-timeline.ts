import type { PeerView } from "./public-head";
import {
  readPublicPost,
  type PublicPacket,
  type PublicPost,
} from "./public-packet";

const MAX_POSTS = 128;

// Nothing enters the displayed list before signature, Wave, grant and live
// association verification. Keep original bytes to recheck after renewal.
export function peerTimeline() {
  const packets = new Map<string, PublicPacket>();
  const posts = new Map<string, PublicPost>();
  let epoch = 0;
  function clear() {
    ++epoch;
    packets.clear();
    posts.clear();
  }

  async function receive(view: PeerView, packet: PublicPacket) {
    const captured = epoch;
    if (!view.current()) return false;
    const result = await readPublicPost(view, packet);
    if (!result || captured !== epoch || !view.current()) return false;
    if (posts.has(result.id)) return true;
    packets.set(result.id, packet);
    posts.set(result.id, result);
    if (posts.size > MAX_POSTS) {
      const first = posts.keys().next().value;
      if (first !== undefined) {
        packets.delete(first);
        posts.delete(first);
      }
    }
    return true;
  }

  async function renew(view: PeerView) {
    const prior = [...packets.values()];
    clear();
    for (const entry of prior) {
      if (!view.current()) return false;
      await receive(view, entry);
    }
    return view.current();
  }

  function list() {
    return Object.freeze(
      [...posts.values()].sort(
        (a, b) => a.claimedAt - b.claimedAt || a.id.localeCompare(b.id)
      )
    );
  }
  const earliestExpiry = () =>
    Math.min(...[...packets.values()].map((p) => p.grant.expires_at));
  return Object.freeze({ clear, receive, renew, list, earliestExpiry });
}
