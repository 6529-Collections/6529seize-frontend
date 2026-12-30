import { ed25519PublicKeyPem } from "@/lib/ai-page/feedSignature";
import { AI_FEED_SIGNING_KEYS } from "@/lib/ai-page/feedSigningKeys";
import type { AiRelease } from "@/lib/ai-page/releaseFeed";
import AiVerifyContent from "./AiVerifyContent";
const SHA256SUMS_SIG = "SHA256SUMS.sig";
export default function AiVerify({ release }: { readonly release: AiRelease }) {
  // Releases from 0.1.0-rc.3 on publish SHA256SUMS without an Ed25519
  // signature; their hashes are vouched for by the signed release list.
  const releaseKey = release.files.some((file) => file.name === SHA256SUMS_SIG)
    ? AI_FEED_SIGNING_KEYS[0]
    : undefined;
  const pem = releaseKey ? ed25519PublicKeyPem(releaseKey) : null;
  return <AiVerifyContent release={release} pem={pem} />;
}
